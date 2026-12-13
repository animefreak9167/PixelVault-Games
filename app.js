var inventory = [];
var cart = [];
var TAX_RATE = 0.06;
var selectedGameId = null;

// Quote-aware CSV parser so commas inside descriptions do not break columns
function parseCSVLine(line) {
  var result = [];
  var current = "";
  var inQuotes = false;

  for (var i = 0; i < line.length; i++) {
    var ch = line[i];
    if (ch === '"') {
      inQuotes = !inQuotes;
    } else if (ch === "," && !inQuotes) {
      result.push(current.trim());
      current = "";
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

function parseCSV(text) {
  var lines = text.split(/\r?\n/).filter(function (l) {
    return l.trim().length > 0;
  });
  var headers = parseCSVLine(lines[0]);
  var items = [];

  for (var i = 1; i < lines.length; i++) {
    var values = parseCSVLine(lines[i]);
    var obj = {};
    for (var j = 0; j < headers.length; j++) {
      obj[headers[j]] = values[j] || "";
    }
    obj.price = parseFloat(obj.price);
    obj.stock_qty = parseInt(obj.stock_qty, 10);
    obj.release_year = parseInt(obj.release_year, 10);
    obj.tagsList = obj.ai_tags ? obj.ai_tags.split(";") : [];
    items.push(obj);
  }
  return items;
}

function populatePlatformFilter(items) {
  var select = document.getElementById("platformSelect");
  select.innerHTML = '<option value="">All Platforms</option>';
  var seen = {};

  items.forEach(function (game) {
    if (!seen[game.platform]) {
      seen[game.platform] = true;
      var opt = document.createElement("option");
      opt.value = game.platform;
      opt.textContent = game.platform;
      select.appendChild(opt);
    }
  });
}

// Feature 1: Filter & Render Catalog
function filterAndRenderCatalog() {
  var query = document.getElementById("searchInput").value.trim().toLowerCase();
  var selectedPlatform = document.getElementById("platformSelect").value;

  var filtered = inventory.filter(function (game) {
    var matchesPlatform = !selectedPlatform || game.platform === selectedPlatform;
    var matchesQuery =
      !query ||
      game.title.toLowerCase().indexOf(query) !== -1 ||
      game.genre.toLowerCase().indexOf(query) !== -1 ||
      game.ai_tags.toLowerCase().indexOf(query) !== -1;
    return matchesPlatform && matchesQuery;
  });

  var status = document.getElementById("statusMessage");
  var container = document.getElementById("catalogContainer");
  status.textContent = "Showing " + filtered.length + " of " + inventory.length + " games";
  container.innerHTML = "";

  if (filtered.length === 0) {
    container.innerHTML = "<p>No games matched your search criteria.</p>";
    return;
  }

  filtered.forEach(function (game) {
    var card = document.createElement("div");
    card.className = "game-card";
    var stockClass = game.stock_qty < 5 ? "low-stock" : "in-stock";
    var stockLabel =
      game.stock_qty === 0
        ? "Out of Stock"
        : game.stock_qty < 5
        ? "Low Stock (" + game.stock_qty + " left)"
        : "In Stock (" + game.stock_qty + ")";

    card.innerHTML =
      "<h3>" + game.title + "</h3>" +
      '<div><span class="badge">' + game.platform + '</span><span class="badge">' + game.condition + "</span></div>" +
      "<p><strong>$" + game.price.toFixed(2) + '</strong> &bull; <span class="' + stockClass + '">' + stockLabel + "</span></p>" +
      "<p>" + game.description + "</p>";

    card.onclick = function () {
      showProductDetail(game);
    };

    container.appendChild(card);
  });
}

// Feature 2: Product Detail & Stock Validation
// Helper: Extract clean 11-char YouTube Video ID
function extractYouTubeId(input) {
  if (!input) return null;
  var trimmed = String(input).trim();
  if (/^[a-zA-Z0-9_-]{11}$/.test(trimmed)) return trimmed;

  var match = trimmed.match(
    /(?:youtube\.com\/(?:watch\?v=|embed\/)|youtu\.be\/)([a-zA-Z0-9_-]{11})/
  );
  return match ? match[1] : null;
}

// Helper: Build lightweight click-to-load thumbnail facade
function buildTrailerFacadeHTML(game) {
  var videoId = extractYouTubeId(game.trailer_id);
  if (!videoId) return "";

  var thumbUrl = "https://i.ytimg.com/vi/" + videoId + "/hqdefault.jpg";
  var watchUrl = "https://www.youtube.com/watch?v=" + videoId;

  return (
    '<div class="trailer-section">' +
      "<h3>Official Trailer</h3>" +
      '<div class="video-facade" data-video-id="' + videoId + '" data-title="' + game.title + ' Trailer" role="button" tabindex="0" aria-label="Play ' + game.title + ' trailer">' +
        '<img src="' + thumbUrl + '" alt="' + game.title + ' trailer thumbnail" loading="lazy" />' +
        '<button type="button" class="play-btn" aria-hidden="true"></button>' +
      "</div>" +
      '<p style="margin: 6px 0 0 0; font-size: 0.82em; text-align: right;">' +
        '<a href="' + watchUrl + '" target="_blank" rel="noopener noreferrer">Watch on YouTube &#8599;</a>' +
      "</p>" +
    "</div>"
  );
}

// Helper: Swap thumbnail facade for autoplaying YouTube iframe
function activateTrailerFacade(facadeEl) {
  var videoId = facadeEl.getAttribute("data-video-id");
  var title = facadeEl.getAttribute("data-title") || "Game Trailer";
  var origin = encodeURIComponent(window.location.origin);

  var iframe = document.createElement("iframe");
  iframe.src =
    "https://www.youtube.com/embed/" +
    videoId +
    "?autoplay=1&rel=0&origin=" +
    origin;
  iframe.title = title;
  iframe.referrerPolicy = "strict-origin-when-cross-origin";
  iframe.allow =
    "accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share";
  iframe.allowFullscreen = true;
  iframe.style.width = "100%";
  iframe.style.height = "100%";
  iframe.style.border = "0";

  facadeEl.innerHTML = "";
  facadeEl.style.cursor = "default";
  facadeEl.appendChild(iframe);
}

function buildExternalLinkHTML(game) {
  if (!game.external_url) return "";
  var url = String(game.external_url).trim();
  if (!/^https?:\/\//i.test(url)) return "";

  return (
    '<a href="' + url + '" ' +
      'target="_blank" ' +
      'rel="noopener noreferrer" ' +
      'class="external-link-btn">' +
      "Official Store Page &#8599;" +
    "</a>"
  );
}

// Reset detail panel to default state & stop any active trailer playback
function resetProductDetail() {
  if (!selectedGameId) return;
  selectedGameId = null;
  var panel = document.getElementById("detailPanel");
  panel.innerHTML =
    "<h2>Game Details</h2>" +
    '<p class="muted">Select any game card to view edition specs, stock availability, and AI discovery tags.</p>';
}

// Feature 2: Product Detail & Stock Validation
function showProductDetail(game) {
  selectedGameId = game.product_id;
  var panel = document.getElementById("detailPanel");
  var stockStatus =
    game.stock_qty > 5
      ? '<span class="in-stock">Available (' + game.stock_qty + " units ready to ship)</span>"
      : game.stock_qty > 0
      ? '<span class="low-stock">Low Stock Alert — Only ' + game.stock_qty + " left!</span>"
      : '<span class="low-stock">Currently Out of Stock</span>';

  var tagsHtml = game.tagsList
    .map(function (t) {
      return '<span class="tag">' + t + "</span>";
    })
    .join(" ");

  var isOutOfStock = game.stock_qty <= 0;
  var btnLabel = isOutOfStock ? "Out of Stock" : "Add to Cart";
  var disabledAttr = isOutOfStock ? "disabled" : "";

  panel.innerHTML =
    '<div class="detail-panel-header">' +
      "<h2>" + game.title + "</h2>" +
      '<button type="button" id="closeDetailBtn" class="close-detail-btn" title="Close details (Esc)">✕</button>' +
    "</div>" +
    "<p><strong>Product ID:</strong> " + game.product_id + "</p>" +
    "<p><strong>Platform:</strong> " + game.platform + " (" + game.release_year + ")</p>" +
    "<p><strong>Genre:</strong> " + game.genre + " &bull; <strong>ESRB:</strong> " + game.esrb_rating + "</p>" +
    "<p><strong>Edition &amp; Condition:</strong> " + game.edition + " (" + game.condition + ")</p>" +
    "<p><strong>Price:</strong> $" + game.price.toFixed(2) + "</p>" +
    "<p><strong>Inventory Status:</strong> " + stockStatus + "</p>" +
    "<p>" + game.description + "</p>" +
    "<p><strong>AI Discovery Tags:</strong><br>" + tagsHtml + "</p>" +
    '<button type="button" class="add-to-cart-btn" ' + disabledAttr + ' onclick="addToCart(\'' + game.product_id + "')\">" +
    btnLabel +
    "</button>" +
    buildExternalLinkHTML(game) +
    buildTrailerFacadeHTML(game);

  // Wire up close button
  document.getElementById("closeDetailBtn").onclick = resetProductDetail;

  // Wire up clickable trailer facade (mouse + keyboard)
  var facade = panel.querySelector(".video-facade");
  if (facade) {
    facade.addEventListener("click", function () {
      activateTrailerFacade(facade);
    }, { once: true });

    facade.addEventListener("keydown", function (e) {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        activateTrailerFacade(facade);
      }
    }, { once: true });
  }
}

// Press Escape to close the active game detail view & stop trailer playback
document.addEventListener("keydown", function (event) {
  if (event.key === "Escape" && selectedGameId) {
    resetProductDetail();
  }
});

// Feature 3: Shopping Cart & Order Calculation
function addToCart(productId) {
  var feedback = document.getElementById("cartFeedback");
  feedback.textContent = "";

  var game = inventory.find(function (item) {
    return String(item.product_id) === String(productId);
  });

  if (!game) return;

  if (game.stock_qty <= 0) {
    feedback.textContent = game.title + " is currently out of stock.";
    return;
  }

  var existing = cart.find(function (item) {
    return String(item.product_id) === String(productId);
  });

  if (existing) {
    if (existing.qty >= game.stock_qty) {
      feedback.textContent = "Max available stock (" + game.stock_qty + ") reached for " + game.title + ".";
      return;
    }
    existing.qty += 1;
  } else {
    cart.push({
      product_id: game.product_id,
      title: game.title,
      platform: game.platform,
      price: game.price,
      qty: 1
    });
  }

  renderCart();
}

function updateCartQty(productId, delta) {
  var feedback = document.getElementById("cartFeedback");
  feedback.textContent = "";

  var index = cart.findIndex(function (item) {
    return String(item.product_id) === String(productId);
  });
  if (index === -1) return;

  var game = inventory.find(function (g) {
    return String(g.product_id) === String(productId);
  });
  var maxStock = game ? game.stock_qty : cart[index].qty;
  var nextQty = cart[index].qty + delta;

  if (nextQty <= 0) {
    cart.splice(index, 1);
  } else if (nextQty > maxStock) {
    feedback.textContent = "Only " + maxStock + " unit(s) in stock for " + cart[index].title + ".";
    return;
  } else {
    cart[index].qty = nextQty;
  }

  renderCart();
}

function renderCart() {
  var itemsContainer = document.getElementById("cartItems");
  var countEl = document.getElementById("cartCount");
  var subtotalEl = document.getElementById("cartSubtotal");
  var taxEl = document.getElementById("cartTax");
  var totalEl = document.getElementById("cartTotal");
  var checkoutBtn = document.getElementById("checkoutBtn");

  var totalItems = cart.reduce(function (sum, item) {
    return sum + item.qty;
  }, 0);
  countEl.textContent = totalItems;

  if (cart.length === 0) {
    itemsContainer.innerHTML = '<p class="muted">Your cart is empty.</p>';
    subtotalEl.textContent = "$0.00";
    taxEl.textContent = "$0.00";
    totalEl.textContent = "$0.00";
    checkoutBtn.disabled = true;
    return;
  }

  itemsContainer.innerHTML = cart
    .map(function (item) {
      var lineTotal = (item.price * item.qty).toFixed(2);
      return (
        '<div class="cart-item">' +
          "<div>" +
            '<div class="cart-item-title">' + item.title + " (" + item.platform + ")</div>" +
            '<div class="cart-item-meta">$' + item.price.toFixed(2) + " each &bull; Line: $" + lineTotal + "</div>" +
          "</div>" +
          '<div class="cart-controls">' +
            '<button type="button" class="qty-btn" onclick="updateCartQty(\'' + item.product_id + "', -1)\">-</button>" +
            "<span>" + item.qty + "</span>" +
            '<button type="button" class="qty-btn" onclick="updateCartQty(\'' + item.product_id + "', 1)\">+</button>" +
          "</div>" +
        "</div>"
      );
    })
    .join("");

  var subtotal = cart.reduce(function (sum, item) {
    return sum + item.price * item.qty;
  }, 0);
  var tax = subtotal * TAX_RATE;
  var total = subtotal + tax;

  subtotalEl.textContent = "$" + subtotal.toFixed(2);
  taxEl.textContent = "$" + tax.toFixed(2);
  totalEl.textContent = "$" + total.toFixed(2);
  checkoutBtn.disabled = false;
}

function initializeData(csvText) {
  inventory = parseCSV(csvText);
  populatePlatformFilter(inventory);
  filterAndRenderCatalog();
  renderCart();
}

// Event Listeners
document.getElementById("searchButton").onclick = filterAndRenderCatalog;
document.getElementById("platformSelect").onchange = filterAndRenderCatalog;

document.getElementById("resetButton").onclick = function () {
  document.getElementById("searchInput").value = "";
  document.getElementById("platformSelect").value = "";
  filterAndRenderCatalog();
};

document.getElementById("searchForm").onsubmit = function (event) {
  event.preventDefault();
  filterAndRenderCatalog();
};

document.getElementById("clearCartBtn").onclick = function () {
  cart = [];
  document.getElementById("cartFeedback").textContent = "";
  renderCart();
};

document.getElementById("checkoutBtn").onclick = function () {
  var feedback = document.getElementById("cartFeedback");

  // Deduct purchased quantities from active session inventory
  cart.forEach(function (cartItem) {
    var catalogGame = inventory.find(function (g) {
      return String(g.product_id) === String(cartItem.product_id);
    });
    if (catalogGame) {
      catalogGame.stock_qty = Math.max(0, catalogGame.stock_qty - cartItem.qty);
    }
  });

  cart = [];
  renderCart();
  filterAndRenderCatalog();

  // Refresh the open detail panel if a game is currently selected
  if (selectedGameId) {
    var activeGame = inventory.find(function (g) {
      return String(g.product_id) === String(selectedGameId);
    });
    if (activeGame) {
      showProductDetail(activeGame);
    }
  }

  feedback.textContent = "Order placed! Session inventory updated.";
};

document.getElementById("csvFileInput").onchange = function (event) {
  var file = event.target.files[0];
  if (!file) return;
  var reader = new FileReader();
  reader.onload = function (e) {
    initializeData(e.target.result);
  };
  reader.readAsText(file);
};

// Automatically load CSV when served over HTTP (e.g. VS Code Live Server)
fetch("pixelvault_games_inventory.csv")
  .then(function (response) {
    if (!response.ok) throw new Error("Failed to load CSV");
    return response.text();
  })
  .then(function (csvText) {
    initializeData(csvText);
  })
  .catch(function () {
    document.getElementById("statusMessage").textContent =
      "Select pixelvault_games_inventory.csv below (or open with VS Code Live Server):";
    document.getElementById("csvFallback").style.display = "block";
  });