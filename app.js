const STORAGE_KEY = "laundrytrack-demo-orders-v1";
const STATUS_STEPS = ["Antrean", "Dicuci", "Dikeringkan", "Disetrika", "Siap Diambil", "Selesai/Diambil"];
const STATUS_CLASSES = {
    "Antrean": "bg-amber-100 text-amber-800",
    "Dicuci": "bg-sky-100 text-sky-800",
    "Dikeringkan": "bg-violet-100 text-violet-800",
    "Disetrika": "bg-indigo-100 text-indigo-800",
    "Siap Diambil": "bg-emerald-100 text-emerald-800",
    "Selesai/Diambil": "bg-slate-100 text-slate-700"
};
const dayMs = 24 * 60 * 60 * 1000;
let orders = [];
let canPersist = true;
let alertTimer;

function dateOffset(days) {
    return new Date(Date.now() + days * dayMs).toISOString();
}

function createDemoOrders() {
    const special = {
        1: { package: "Express", status: "Dicuci", phone: "081234567890" },
        4: { package: "Reguler", status: "Dicuci", phone: "081234567890", dueAt: dateOffset(-1) },
        11: { package: "Reguler", status: "Dicuci", phone: "081234567890" },
        35: { package: "Reguler", status: "Siap Diambil", phone: "081234567890" },
        52: { package: "Express", status: "Selesai/Diambil", phone: "081299999999" }
    };

    return Array.from({ length: 52 }, function (_, index) {
        const number = index + 1;
        const preset = special[number] || {};
        const packageName = preset.package || (number % 5 === 0 ? "Express" : "Reguler");
        const status = preset.status || STATUS_STEPS[(number + 1) % 6];
        const dueDays = packageName === "Express" ? 1 : 3;

        return {
            id: "LND-" + String(number).padStart(3, "0"),
            name: "Pelanggan Demo " + String(number).padStart(2, "0"),
            phone: preset.phone || ("0812" + String(30000000 + number).padStart(8, "0")),
            package: packageName,
            status: status,
            createdAt: dateOffset(-1),
            dueAt: preset.dueAt || dateOffset(dueDays - 1)
        };
    });
}

function showAlert(message, duration) {
    const alert = document.getElementById("app-alert");
    if (!alert) return;
    alert.textContent = message;
    alert.classList.remove("hidden");
    window.clearTimeout(alertTimer);
    if (duration !== 0) {
        alertTimer = window.setTimeout(function () {
            alert.classList.add("hidden");
        }, duration || 5000);
    }
}

function saveOrders() {
    if (!canPersist) {
        showAlert("Penyimpanan browser tidak tersedia. Perubahan hanya berlaku sementara di halaman ini.", 0);
        return false;
    }
    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(orders));
        return true;
    } catch (error) {
        canPersist = false;
        showAlert("Pesanan berubah di halaman ini, tetapi gagal disimpan di browser: " + error.message, 0);
        return false;
    }
}

function loadOrders() {
    try {
        const saved = localStorage.getItem(STORAGE_KEY);
        if (saved === null) {
            orders = createDemoOrders();
            saveOrders();
            return;
        }

        const parsed = JSON.parse(saved);
        if (!Array.isArray(parsed) || parsed.some(function (order) {
            return !order || typeof order.id !== "string" || typeof order.phone !== "string" ||
                typeof order.status !== "string" || !STATUS_STEPS.includes(order.status);
        })) {
            throw new Error("Format data pesanan tidak dikenali.");
        }
        orders = parsed;
    } catch (error) {
        canPersist = false;
        orders = createDemoOrders();
        showAlert("Data tersimpan tidak dapat dibaca (" + error.message + "). Demo dimuat sementara; data lama tidak ditimpa.", 0);
    }
}

function escapeHtml(value) {
    return String(value).replace(/[&<>"']/g, function (character) {
        return {
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#39;"
        }[character];
    });
}

function normalizeText(value) {
    return String(value || "").trim().toUpperCase().replace(/[\s-]/g, "");
}

function normalizePhone(value) {
    let digits = String(value || "").replace(/\D/g, "");
    if (digits.indexOf("62") === 0) digits = "0" + digits.slice(2);
    return digits;
}

function formatDate(value) {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "-";
    return new Intl.DateTimeFormat("id-ID", { dateStyle: "medium" }).format(date);
}

function isLate(order) {
    return order.status !== "Siap Diambil" && order.status !== "Selesai/Diambil" &&
        new Date(order.dueAt).getTime() < Date.now();
}

function statusBadge(status) {
    const classes = STATUS_CLASSES[status] || "bg-slate-100 text-slate-700";
    return '<span class="inline-flex px-2.5 py-1 rounded-full text-xs font-semibold ' +
        classes + '">' + escapeHtml(status) + "</span>";
}

function renderProgress(status) {
    const currentIndex = STATUS_STEPS.indexOf(status);
    return '<ol class="grid grid-cols-3 sm:grid-cols-6 gap-2 mt-5" aria-label="Progres pesanan">' +
        STATUS_STEPS.map(function (step, index) {
            const active = index <= currentIndex;
            return '<li class="rounded-lg p-2 text-center text-[10px] sm:text-xs font-semibold ' +
                (active ? "bg-brand-100 text-brand-700" : "bg-slate-100 text-slate-400") + '">' +
                escapeHtml(step) + "</li>";
        }).join("") + "</ol>";
}

function renderCustomerResults(results, query) {
    const container = document.getElementById("customer-result-container");
    if (!results.length) {
        container.innerHTML = '<div class="rounded-2xl border border-amber-200 bg-amber-50 p-5 text-left text-sm text-amber-900" role="status">' +
            'Pesanan untuk <strong>' + escapeHtml(query) + "</strong> tidak ditemukan. Periksa kembali nomor resi atau WhatsApp." +
            "</div>";
        return;
    }

    container.innerHTML = results.map(function (order) {
        const lateBanner = isLate(order)
            ? '<p class="mt-4 rounded-lg bg-rose-50 px-3 py-2 text-sm font-semibold text-rose-700">Pesanan terlambat dari estimasi. Silakan hubungi laundry.</p>'
            : "";
        return '<article class="animate-fade-in rounded-2xl border border-brand-100 bg-white p-5 text-left shadow-sm sm:p-6">' +
            '<div class="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">' +
                '<div><p class="text-xs font-semibold uppercase tracking-wider text-slate-400">Nomor Resi</p>' +
                '<h3 class="mt-1 text-xl font-extrabold text-slate-900">' + escapeHtml(order.id) + "</h3>" +
                '<p class="mt-1 text-sm text-slate-500">' + escapeHtml(order.name) + " · Paket " + escapeHtml(order.package) + "</p></div>" +
                statusBadge(order.status) +
            "</div>" +
            '<div class="mt-4 grid grid-cols-1 gap-3 rounded-xl bg-slate-50 p-4 text-sm sm:grid-cols-2">' +
                '<p><span class="text-slate-500">Estimasi selesai</span><br><strong>' + escapeHtml(formatDate(order.dueAt)) + "</strong></p>" +
                '<p><span class="text-slate-500">WhatsApp terdaftar</span><br><strong>' + escapeHtml(order.phone) + "</strong></p>" +
            "</div>" + lateBanner + renderProgress(order.status) +
            "</article>";
    }).join("");
}

function handleCustomerSearch(event) {
    event.preventDefault();
    const raw = document.getElementById("customer-search-input").value.trim();
    const normalized = normalizeText(raw);
    const phone = normalizePhone(raw);
    const results = orders.filter(function (order) {
        return normalizeText(order.id) === normalized ||
            (phone.length >= 8 && normalizePhone(order.phone) === phone);
    });
    renderCustomerResults(results, raw);
}

function quickSearch(value) {
    const input = document.getElementById("customer-search-input");
    input.value = value;
    document.getElementById("customer-search-form").requestSubmit();
}

function switchTab(tab) {
    const isCustomer = tab === "customer";
    document.getElementById("view-customer").classList.toggle("hidden", !isCustomer);
    document.getElementById("view-admin").classList.toggle("hidden", isCustomer);
    document.getElementById("tab-btn-customer").setAttribute("aria-selected", String(isCustomer));
    document.getElementById("tab-btn-admin").setAttribute("aria-selected", String(!isCustomer));
    document.getElementById("tab-btn-customer").classList.toggle("bg-white", isCustomer);
    document.getElementById("tab-btn-customer").classList.toggle("text-brand-600", isCustomer);
    document.getElementById("tab-btn-customer").classList.toggle("shadow-sm", isCustomer);
    document.getElementById("tab-btn-admin").classList.toggle("bg-white", !isCustomer);
    document.getElementById("tab-btn-admin").classList.toggle("text-brand-600", !isCustomer);
    document.getElementById("tab-btn-admin").classList.toggle("shadow-sm", !isCustomer);
    if (!isCustomer) renderAdmin();
}

function toggleOrderForm() {
    const panel = document.getElementById("order-form-panel");
    const isOpening = panel.classList.contains("hidden");
    panel.classList.toggle("hidden", !isOpening);
    document.getElementById("form-chevron").classList.toggle("rotate-180", isOpening);
    if (isOpening) {
        updateEstimatedDateDisplay();
        document.getElementById("input-resi").value = nextReceiptId();
        document.getElementById("input-name").focus();
    }
}

function nextReceiptId() {
    const highest = orders.reduce(function (current, order) {
        const match = order.id.match(/^LND-(\d+)$/i);
        return match ? Math.max(current, Number(match[1])) : current;
    }, 0);
    return "LND-" + String(highest + 1).padStart(3, "0");
}

function updateEstimatedDateDisplay() {
    const selected = document.querySelector('input[name="package"]:checked');
    const days = selected && selected.value === "Express" ? 1 : 3;
    document.getElementById("estimated-date").textContent =
        "Estimasi selesai: " + formatDate(dateOffset(days));
}

function setFormMessage(message, isError) {
    const element = document.getElementById("admin-form-message");
    element.textContent = message;
    element.className = "md:col-span-2 lg:col-span-12 text-sm " + (isError ? "text-rose-600" : "text-emerald-700");
}

function handleAddOrder(event) {
    event.preventDefault();
    const id = document.getElementById("input-resi").value.trim().toUpperCase();
    const name = document.getElementById("input-name").value.trim();
    const phone = normalizePhone(document.getElementById("input-wa").value);
    const selected = document.querySelector('input[name="package"]:checked');
    const packageName = selected ? selected.value : "Reguler";

    if (!/^LND-\d{3,}$/i.test(id)) {
        setFormMessage("Format resi harus seperti LND-053.", true);
        return;
    }
    if (orders.some(function (order) { return order.id.toUpperCase() === id; })) {
        setFormMessage("Nomor resi tersebut sudah digunakan.", true);
        return;
    }
    if (!name || phone.length < 8 || phone.length > 15) {
        setFormMessage("Isi nama dan nomor WhatsApp yang valid (8–15 digit).", true);
        return;
    }

    const days = packageName === "Express" ? 1 : 3;
    orders.unshift({
        id: id,
        name: name,
        phone: phone,
        package: packageName,
        status: "Antrean",
        createdAt: new Date().toISOString(),
        dueAt: dateOffset(days)
    });
    const saved = saveOrders();
    event.currentTarget.reset();
    document.getElementById("input-resi").value = nextReceiptId();
    document.querySelector('input[name="package"][value="Reguler"]').checked = true;
    updateEstimatedDateDisplay();
    setFormMessage(
        saved ? "Pesanan " + id + " berhasil ditambahkan dan disimpan." :
            "Pesanan " + id + " ditambahkan sementara, tetapi tidak tersimpan di browser.",
        !saved
    );
    renderAdmin();
}

function updateOrderStatus(id, status) {
    if (!STATUS_STEPS.includes(status)) {
        showAlert("Status yang dipilih tidak dikenali.");
        return;
    }
    const order = orders.find(function (item) { return item.id === id; });
    if (!order) {
        showAlert("Pesanan tidak ditemukan.");
        return;
    }
    order.status = status;
    const saved = saveOrders();
    renderAdmin();
    if (saved) showAlert("Status " + id + " disimpan sebagai " + status + ".");
}

function renderAdmin() {
    const active = orders.filter(function (order) {
        return order.status !== "Selesai/Diambil";
    });
    const urgent = active.filter(isLate).length;
    document.getElementById("stat-active").textContent = String(active.length);
    document.getElementById("stat-urgent-sub").textContent = urgent + " terlambat / jatuh tempo";
    document.getElementById("stat-express").textContent = String(active.filter(function (order) {
        return order.package === "Express";
    }).length);
    document.getElementById("stat-ready").textContent = String(orders.filter(function (order) {
        return order.status === "Siap Diambil";
    }).length);
    document.getElementById("stat-done").textContent = String(orders.filter(function (order) {
        return order.status === "Selesai/Diambil";
    }).length);
    document.getElementById("stat-total-sub").textContent = "Dari " + orders.length + " total pesanan";

    const query = normalizeText(document.getElementById("admin-filter-input").value);
    const filtered = orders.filter(function (order) {
        return !query || normalizeText(order.id + order.name + order.phone).includes(query);
    });
    const list = document.getElementById("admin-order-list");
    if (!filtered.length) {
        list.innerHTML = '<p class="p-6 text-sm text-slate-500">Tidak ada pesanan yang cocok.</p>';
        return;
    }

    list.innerHTML = filtered.map(function (order) {
        const options = STATUS_STEPS.map(function (status) {
            return '<option value="' + escapeHtml(status) + '"' +
                (order.status === status ? " selected" : "") + ">" + escapeHtml(status) + "</option>";
        }).join("");
        return '<article class="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">' +
            '<div class="min-w-0"><div class="flex flex-wrap items-center gap-2">' +
                '<strong class="text-sm text-slate-900">' + escapeHtml(order.id) + "</strong>" +
                statusBadge(order.status) +
                (isLate(order) ? '<span class="text-xs font-semibold text-rose-600">Terlambat</span>' : "") +
            "</div><p class=\"mt-1 text-sm text-slate-700\">" + escapeHtml(order.name) +
                " · " + escapeHtml(order.phone) + "</p><p class=\"text-xs text-slate-500\">Paket " +
                escapeHtml(order.package) + " · Estimasi " + escapeHtml(formatDate(order.dueAt)) + "</p></div>" +
            '<label class="flex items-center gap-2 text-xs font-semibold text-slate-600">Status' +
                '<select data-order-id="' + escapeHtml(order.id) + '" class="order-status-select rounded-lg border border-slate-200 px-2.5 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-400">' +
                    options +
                "</select></label>" +
        "</article>";
    }).join("");

    list.querySelectorAll(".order-status-select").forEach(function (select) {
        select.addEventListener("change", function (event) {
            updateOrderStatus(event.currentTarget.dataset.orderId, event.currentTarget.value);
        });
    });
}

function initialize() {
    loadOrders();
    document.getElementById("customer-search-form").addEventListener("submit", handleCustomerSearch);
    document.getElementById("admin-order-form").addEventListener("submit", handleAddOrder);
    document.getElementById("admin-filter-input").addEventListener("input", renderAdmin);
    document.getElementById("input-resi").value = nextReceiptId();
    updateEstimatedDateDisplay();
    renderAdmin();
}

window.switchTab = switchTab;
window.quickSearch = quickSearch;
window.toggleOrderForm = toggleOrderForm;
window.updateEstimatedDateDisplay = updateEstimatedDateDisplay;
window.handleCustomerSearch = handleCustomerSearch;
window.handleAddOrder = handleAddOrder;
initialize();
