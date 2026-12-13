const rupiah = (num) => 'Rp ' + Number(num || 0).toLocaleString('id-ID');
const TOKEN_KEY = 'simoi_token';
const USER_KEY = 'simoi_user';
const SIDEBAR_COLLAPSED_KEY = 'simoi_sidebar_collapsed';

const ROLE_PERMISSIONS = {
    superadmin: {
        title: 'Dashboard Operasional (Super Admin)',
        subtitle: 'Pemantauan menyeluruh SDM & penggajian, arsip digital, stok gudang, invoicing pelanggan, dan audit log sistem.',
        tabs: ['dashboard', 'hris', 'archive', 'inventory', 'invoices', 'logs']
    },
    hr_finance: {
        title: 'Dashboard HR & Keuangan',
        subtitle: 'Pusat kontrol data karyawan aktif, pembuatan & pengiriman slip gaji, arsip dokumen, serta status invoice pelanggan.',
        tabs: ['dashboard', 'hris', 'archive', 'invoices']
    },
    warehouse: {
        title: 'Dashboard Gudang & Inventori',
        subtitle: 'Pemantauan stok barang, ambang batas minimum, mutasi masuk/keluar, dan dokumen operasional gudang.',
        tabs: ['dashboard', 'archive', 'inventory']
    },
    employee: {
        title: 'Portal Karyawan SIMOI',
        subtitle: 'Akses informasi internal perusahaan dan dokumen arsip yang tersedia untuk akun Anda.',
        tabs: ['dashboard', 'archive']
    }
};

let allSystemLogs = [];

function getToken() {
    return localStorage.getItem(TOKEN_KEY);
}

function getCurrentUser() {
    const raw = localStorage.getItem(USER_KEY);
    return raw ? JSON.parse(raw) : null;
}

function setSession(token, user) {
    localStorage.setItem(TOKEN_KEY, token);
    localStorage.setItem(USER_KEY, JSON.stringify(user));
}

function clearSession() {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
}

// Kontrol Sidebar Buka / Tutup (Desktop & Mobile)
const sidebarEl = document.getElementById('sidebar');
const sidebarToggleBtn = document.getElementById('sidebarToggleBtn');
const sidebarToggleIcon = document.getElementById('sidebarToggleIcon');
const mobileMenuBtn = document.getElementById('mobileMenuBtn');
const sidebarBackdrop = document.getElementById('sidebarBackdrop');

function isMobileSidebar() {
    return window.innerWidth <= 780;
}

function setSidebarCollapsed(collapsed, persist = true) {
    if (!sidebarEl) return;
    sidebarEl.classList.toggle('collapsed', Boolean(collapsed));
    if (sidebarToggleIcon) {
        sidebarToggleIcon.textContent = collapsed ? '▸' : '☰';
    }
    if (persist) {
        localStorage.setItem(SIDEBAR_COLLAPSED_KEY, collapsed ? '1' : '0');
    }
}

function setMobileSidebarOpen(open) {
    if (!sidebarEl || !sidebarBackdrop) return;
    sidebarEl.classList.toggle('mobile-open', Boolean(open));
    sidebarBackdrop.classList.toggle('hidden', !open);
}

function initSidebarState() {
    const saved = localStorage.getItem(SIDEBAR_COLLAPSED_KEY) === '1';
    if (isMobileSidebar()) {
        sidebarEl.classList.remove('collapsed');
        setMobileSidebarOpen(false);
    } else {
        setMobileSidebarOpen(false);
        setSidebarCollapsed(saved, false);
    }
}

sidebarToggleBtn.addEventListener('click', () => {
    if (isMobileSidebar()) {
        setMobileSidebarOpen(false);
        return;
    }
    const nextCollapsed = !sidebarEl.classList.contains('collapsed');
    setSidebarCollapsed(nextCollapsed, true);
});

mobileMenuBtn.addEventListener('click', () => {
    const isOpen = sidebarEl.classList.contains('mobile-open');
    setMobileSidebarOpen(!isOpen);
});

sidebarBackdrop.addEventListener('click', () => {
    setMobileSidebarOpen(false);
});

window.addEventListener('resize', () => {
    initSidebarState();
});

// Helper fetch otomatis menyertakan Bearer Token
async function apiFetch(url, options = {}) {
    const headers = { ...(options.headers || {}) };
    const token = getToken();
    if (token) {
        headers.Authorization = `Bearer ${token}`;
    }
    return fetch(url, { ...options, headers });
}

function switchTab(tabName) {
    document.querySelectorAll('.nav-btn').forEach(b => {
        b.classList.toggle('active', b.dataset.tab === tabName);
    });
    document.querySelectorAll('.tab-content').forEach(t => {
        t.classList.toggle('active', t.id === tabName);
    });
    if (isMobileSidebar()) {
        setMobileSidebarOpen(false);
    }
}

function applyRoleUI(user) {
    const config = ROLE_PERMISSIONS[user.role] || ROLE_PERMISSIONS.employee;
    const allowedTabs = config.tabs;

    document.getElementById('dashboardTitle').textContent = config.title;
    document.getElementById('dashboardSubtitle').textContent = config.subtitle;

    document.querySelectorAll('.nav-btn').forEach(btn => {
        const isAllowed = allowedTabs.includes(btn.dataset.tab);
        btn.classList.toggle('hidden', !isAllowed);
    });

    document.getElementById('cardEmployees').classList.toggle('hidden', !allowedTabs.includes('hris'));
    document.getElementById('cardDocs').classList.toggle('hidden', !allowedTabs.includes('archive'));
    document.getElementById('cardLowStock').classList.toggle('hidden', !allowedTabs.includes('inventory'));
    document.getElementById('cardUnpaid').classList.toggle('hidden', !allowedTabs.includes('invoices'));

    document.getElementById('panelHrSummary').classList.toggle('hidden', !allowedTabs.includes('hris'));
    document.getElementById('panelFinanceArchiveSummary').classList.toggle(
        'hidden',
        !allowedTabs.includes('archive') && !allowedTabs.includes('invoices')
    );

    switchTab('dashboard');
}

function showLoginScreen(errorMessage = '') {
    setMobileSidebarOpen(false);
    allSystemLogs = [];
    document.getElementById('appShell').classList.add('hidden');
    document.getElementById('loginScreen').classList.remove('hidden');
    document.getElementById('loginError').textContent = errorMessage;
}

function showAppScreen(user) {
    document.getElementById('loginScreen').classList.add('hidden');
    document.getElementById('appShell').classList.remove('hidden');
    initSidebarState();
    document.getElementById('userInfo').innerHTML = `
        <strong>${user.name}</strong><br>
        <span>${user.email}</span><br>
        <span>Role: <strong>${user.role}</strong></span>
    `;
    applyRoleUI(user);
}

// Deteksi Caps Lock pada input password
const loginPasswordInput = document.getElementById('loginPassword');
const capsWarningEl = document.getElementById('capsWarning');

function updateCapsLockState(e) {
    if (typeof e.getModifierState === 'function') {
        capsWarningEl.classList.toggle('hidden', !e.getModifierState('CapsLock'));
    }
}

loginPasswordInput.addEventListener('keydown', updateCapsLockState);
loginPasswordInput.addEventListener('keyup', updateCapsLockState);

// Toggle Lihat / Sembunyikan Password
document.getElementById('togglePasswordBtn').addEventListener('click', () => {
    const toggleBtn = document.getElementById('togglePasswordBtn');
    const isHidden = loginPasswordInput.type === 'password';
    loginPasswordInput.type = isHidden ? 'text' : 'password';
    toggleBtn.textContent = isHidden ? 'HIDE' : 'SHOW';
});

// Navigasi Tab
document.querySelectorAll('.nav-btn').forEach(btn => {
    btn.addEventListener('click', () => {
        switchTab(btn.dataset.tab);
    });
});

// Submit Form Login
document.getElementById('loginForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const submitBtn = document.getElementById('loginSubmitBtn');
    document.getElementById('loginError').textContent = '';
    submitBtn.disabled = true;
    submitBtn.textContent = 'Memeriksa...';

    try {
        const res = await fetch('/api/auth/login', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                email: document.getElementById('loginEmail').value.trim(),
                password: loginPasswordInput.value
            })
        });

        const data = await res.json();
        if (!res.ok) {
            document.getElementById('loginError').textContent = data.error || 'Login gagal.';
            return;
        }

        setSession(data.token, data.user);
        showAppScreen(data.user);
        await loadAll();
    } catch {
        document.getElementById('loginError').textContent = 'Tidak dapat terhubung ke server SIMOI.';
    } finally {
        submitBtn.disabled = false;
        submitBtn.textContent = 'Sign in';
    }
});

// Tombol Logout
document.getElementById('logoutBtn').addEventListener('click', () => {
    clearSession();
    loginPasswordInput.type = 'password';
    document.getElementById('togglePasswordBtn').textContent = 'SHOW';
    showLoginScreen();
});

// Cek Kesehatan Sistem & DB
async function checkHealth() {
    const el = document.getElementById('systemStatus');
    const loginHealthEl = document.getElementById('loginHealthInfo');
    try {
        const res = await fetch('/api/health');
        const data = await res.json();
        const isOk = data.status === 'OK';
        el.textContent = isOk ? 'Sistem & DB: Online' : 'DB Error';
        el.style.color = isOk ? '#4ade80' : '#f87171';
        if (loginHealthEl) {
            loginHealthEl.textContent = isOk ? 'Server & Database Terhubung' : 'Gangguan Koneksi Database';
            loginHealthEl.style.color = isOk ? '#a7f3d0' : '#fca5a5';
        }
    } catch {
        el.textContent = 'Server Offline';
        el.style.color = '#f87171';
        if (loginHealthEl) {
            loginHealthEl.textContent = 'Server Tidak Terjangkau';
            loginHealthEl.style.color = '#fca5a5';
        }
    }
}

// Download file terproteksi token (Arsip & Slip Gaji)
window.downloadProtectedFile = async (url, fallbackFilename) => {
    const res = await apiFetch(url);
    if (!res.ok) {
        const err = await res.json().catch(() => ({ error: 'Gagal mengunduh file.' }));
        alert(err.error || 'Gagal mengunduh file.');
        return;
    }

    const blob = await res.blob();
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = fallbackFilename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(link.href);
};

// Normalisasi & Render System Logs (Superadmin)
function normalizeLogRow(row = {}) {
    const rawLevel = String(row.level || row.log_level || 'INFO').toUpperCase();
    const moduleName = String(row.module || row.source || 'SYSTEM').toUpperCase();
    const actionName = row.action || row.event || '-';
    const userLabel = row.user_email || row.email || row.user_name || (row.user_id ? `User #${row.user_id}` : 'Sistem');
    const detailText = row.details || row.detail || row.message || '-';
    const timestamp = row.created_at || row.timestamp || row.logged_at || null;

    return {
        timestamp,
        formattedTime: timestamp ? new Date(timestamp).toLocaleString('id-ID') : '-',
        level: rawLevel,
        module: moduleName,
        action: actionName,
        user: userLabel,
        detail: detailText
    };
}

function updateLogModuleOptions(logs) {
    const select = document.getElementById('logModuleFilter');
    if (!select) return;
    const currentVal = select.value || 'ALL';
    const modules = Array.from(new Set(logs.map(l => l.module).filter(Boolean))).sort();
    select.innerHTML = '<option value="ALL">Semua Modul</option>' +
        modules.map(m => `<option value="${m}">${m}</option>`).join('');
    if (modules.includes(currentVal)) {
        select.value = currentVal;
    }
}

function getFilteredLogs() {
    const keyword = (document.getElementById('logSearchInput')?.value || '').trim().toLowerCase();
    const levelFilter = document.getElementById('logLevelFilter')?.value || 'ALL';
    const moduleFilter = document.getElementById('logModuleFilter')?.value || 'ALL';

    return allSystemLogs.filter(entry => {
        if (levelFilter !== 'ALL' && entry.level !== levelFilter) return false;
        if (moduleFilter !== 'ALL' && entry.module !== moduleFilter) return false;
        if (keyword) {
            const haystack = `${entry.formattedTime} ${entry.level} ${entry.module} ${entry.action} ${entry.user} ${entry.detail}`.toLowerCase();
            if (!haystack.includes(keyword)) return false;
        }
        return true;
    });
}

function renderSystemLogsTable() {
    const filtered = getFilteredLogs();
    const tbody = document.getElementById('logsTable');

    document.getElementById('statLogsTotal').textContent = String(allSystemLogs.length);
    document.getElementById('statLogsInfo').textContent = String(allSystemLogs.filter(l => l.level === 'INFO').length);
    document.getElementById('statLogsWarn').textContent = String(allSystemLogs.filter(l => l.level === 'WARN').length);
    document.getElementById('statLogsError').textContent = String(allSystemLogs.filter(l => l.level === 'ERROR').length);
    document.getElementById('metaLogsTotal').textContent = allSystemLogs.length
        ? `Menampilkan ${filtered.length} dari ${allSystemLogs.length} catatan log`
        : 'Belum ada catatan log pada sistem';

    if (!tbody) return;

    if (!filtered.length) {
        tbody.innerHTML = '<tr><td colspan="6" class="empty-cell">Tidak ada log yang cocok dengan filter saat ini.</td></tr>';
        return;
    }

    tbody.innerHTML = filtered.map(entry => {
        const levelClass = entry.level === 'ERROR'
            ? 'danger'
            : (entry.level === 'WARN' ? 'warning' : '');
        return `
            <tr>
                <td>${entry.formattedTime}</td>
                <td><strong class="${levelClass}">${entry.level}</strong></td>
                <td><strong>${entry.module}</strong></td>
                <td>${entry.action}</td>
                <td>${entry.user}</td>
                <td>${entry.detail}</td>
            </tr>
        `;
    }).join('');
}

async function loadSystemLogs() {
    const msgEl = document.getElementById('logsMsg');
    const tbody = document.getElementById('logsTable');
    if (msgEl) msgEl.textContent = '';

    const endpoints = ['/api/logs', '/api/system-logs', '/api/audit-logs'];
    for (const url of endpoints) {
        try {
            const res = await apiFetch(url);
            if (res.status === 404) continue;
            if (!res.ok) {
                const err = await res.json().catch(() => ({ error: 'Gagal memuat log sistem.' }));
                if (msgEl) msgEl.textContent = err.error || 'Gagal memuat log sistem.';
                return;
            }
            const payload = await res.json();
            const rawList = Array.isArray(payload)
                ? payload
                : (Array.isArray(payload.logs) ? payload.logs : (Array.isArray(payload.data) ? payload.data : []));

            allSystemLogs = rawList.map(normalizeLogRow);
            updateLogModuleOptions(allSystemLogs);
            renderSystemLogsTable();
            return;
        } catch {
            // Coba endpoint alternatif berikutnya bila ada
        }
    }

    allSystemLogs = [];
    renderSystemLogsTable();
    if (tbody) {
        tbody.innerHTML = '<tr><td colspan="6" class="empty-cell">Endpoint API log (/api/logs) belum tersedia di server.</td></tr>';
    }
}

function exportLogsToCsv() {
    const rows = getFilteredLogs();
    if (!rows.length) {
        alert('Tidak ada data log untuk diekspor.');
        return;
    }

    const escapeCsv = (val) => `"${String(val ?? '').replace(/"/g, '""')}"`;
    const header = ['Waktu', 'Level', 'Modul', 'Aksi', 'User', 'Detail'].map(escapeCsv).join(',');
    const lines = rows.map(r => [r.formattedTime, r.level, r.module, r.action, r.user, r.detail].map(escapeCsv).join(','));
    const csvContent = '\uFEFF' + [header, ...lines].join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = `simoi_system_logs_${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(link.href);
}

document.getElementById('logSearchInput')?.addEventListener('input', renderSystemLogsTable);
document.getElementById('logLevelFilter')?.addEventListener('change', renderSystemLogsTable);
document.getElementById('logModuleFilter')?.addEventListener('change', renderSystemLogsTable);
document.getElementById('refreshLogsBtn')?.addEventListener('click', loadSystemLogs);
document.getElementById('exportLogsCsvBtn')?.addEventListener('click', exportLogsToCsv);

// Susun Ringkasan Data Padat di Dashboard
function renderDashboardInsights({ employees = [], payslips = [], docs = [], items = [], invoices = [] }) {
    const totalBaseSalary = employees.reduce((acc, e) => acc + Number(e.base_salary || 0), 0);
    const sentPayslips = payslips.filter(s => String(s.sent_status || '').toLowerCase() === 'sent').length;

    document.getElementById('metaEmployees').textContent = employees.length
        ? `Rata-rata gaji pokok ${rupiah(Math.round(totalBaseSalary / employees.length))}`
        : 'Belum ada data karyawan aktif';
    document.getElementById('sumBaseSalary').textContent = rupiah(totalBaseSalary);
    document.getElementById('sumPayslipCount').textContent = String(payslips.length);
    document.getElementById('sumPayslipSent').textContent = `${sentPayslips} / ${payslips.length}`;
    document.getElementById('hrSummaryText').textContent = employees.length
        ? `${employees.length} karyawan aktif terdaftar dengan total gaji pokok bulanan ${rupiah(totalBaseSalary)} dan ${payslips.length} riwayat slip gaji.`
        : 'Belum ada karyawan aktif yang tercatat pada modul HRIS.';

    const unpaidInvoices = invoices.filter(v => v.status !== 'paid');
    const paidInvoices = invoices.filter(v => v.status === 'paid');
    const unpaidAmount = unpaidInvoices.reduce((acc, v) => acc + Number(v.total_amount || 0), 0);
    const latestDoc = docs[0];

    document.getElementById('metaDocs').textContent = latestDoc
        ? `Terbaru: ${latestDoc.title} (${latestDoc.category})`
        : 'Belum ada arsip dokumen tersimpan';
    document.getElementById('metaUnpaid').textContent = unpaidInvoices.length
        ? `Total tagihan terbuka ${rupiah(unpaidAmount)}`
        : 'Seluruh invoice pelanggan sudah lunas';

    document.getElementById('sumUnpaidAmount').textContent = rupiah(unpaidAmount);
    document.getElementById('sumPaidCount').textContent = String(paidInvoices.length);
    document.getElementById('sumLatestDoc').textContent = latestDoc ? latestDoc.category : '-';
    document.getElementById('financeSummaryText').textContent =
        `${docs.length} dokumen terarsip dan ${invoices.length} invoice tercatat (${unpaidInvoices.length} belum lunas senilai ${rupiah(unpaidAmount)}).`;

    const lowStockItems = items.filter(i => Number(i.stock) <= Number(i.min_stock));
    document.getElementById('metaLowStock').textContent = items.length
        ? `${lowStockItems.length} dari ${items.length} item berada pada/di bawah batas minimum`
        : 'Belum ada master barang di gudang';

    const overviewRows = [];

    docs.slice(0, 3).forEach(d => {
        overviewRows.push({
            type: 'Arsip Dokumen',
            ref: d.title,
            meta: `${d.category} • ${new Date(d.uploaded_at).toLocaleDateString('id-ID')}`,
            status: d.file_name
        });
    });

    invoices.slice(0, 3).forEach(v => {
        overviewRows.push({
            type: 'Invoice Customer',
            ref: `${v.invoice_number} — ${v.customer_name}`,
            meta: `Jatuh tempo ${new Date(v.due_date).toLocaleDateString('id-ID')}`,
            status: `${String(v.status || '').toUpperCase()} (${rupiah(v.total_amount)})`
        });
    });

    payslips.slice(0, 2).forEach(s => {
        overviewRows.push({
            type: 'Slip Gaji',
            ref: `${s.full_name} (${s.period})`,
            meta: `Status kirim: ${String(s.sent_status || '').toUpperCase()}`,
            status: rupiah(s.net_salary)
        });
    });

    const tbody = document.getElementById('dashboardOverviewTable');
    if (!overviewRows.length) {
        tbody.innerHTML = '<tr><td colspan="4" class="empty-cell">Belum ada aktivitas dokumen, slip gaji, atau invoice untuk ditampilkan.</td></tr>';
        return;
    }

    tbody.innerHTML = overviewRows.slice(0, 6).map(r => `
        <tr>
            <td><strong>${r.type}</strong></td>
            <td>${r.ref}</td>
            <td>${r.meta}</td>
            <td><strong>${r.status}</strong></td>
        </tr>
    `).join('');
}

// Muat Data Sesuai Role User Aktif
async function loadAll() {
    await checkHealth();
    const user = getCurrentUser();
    if (!user) return;

    const allowedTabs = (ROLE_PERMISSIONS[user.role] || ROLE_PERMISSIONS.employee).tabs;
    const snapshot = { employees: [], payslips: [], docs: [], items: [], invoices: [] };

    // 1. HRIS & Slip Gaji
    if (allowedTabs.includes('hris')) {
        const empRes = await apiFetch('/api/hris/employees');
        if (empRes.ok) {
            const employees = await empRes.json();
            snapshot.employees = employees;
            document.getElementById('statEmployees').textContent = employees.length;
            document.getElementById('empSelect').innerHTML = '<option value="">-- Pilih Karyawan --</option>' +
                employees.map(e => `<option value="${e.id}">${e.nik} - ${e.full_name}</option>`).join('');
            document.getElementById('employeeTable').innerHTML = employees.length
                ? employees.map(e => `
                    <tr>
                        <td>${e.nik}</td>
                        <td>${e.full_name}</td>
                        <td>${e.department || '-'}</td>
                        <td>${e.position || '-'}</td>
                        <td>${rupiah(e.base_salary)}</td>
                    </tr>
                `).join('')
                : '<tr><td colspan="5" class="empty-cell">Belum ada data karyawan.</td></tr>';
        }

        const slipRes = await apiFetch('/api/hris/payslips');
        if (slipRes.ok) {
            const payslips = await slipRes.json();
            snapshot.payslips = payslips;
            document.getElementById('payslipTable').innerHTML = payslips.length
                ? payslips.map(s => `
                    <tr>
                        <td>${s.period}</td>
                        <td>${s.full_name} (${s.nik})</td>
                        <td>${s.email || '-'}</td>
                        <td><strong>${rupiah(s.net_salary)}</strong></td>
                        <td>${String(s.sent_status || '').toUpperCase()}</td>
                        <td>
                            <button class="btn-sm" onclick="downloadProtectedFile('/api/hris/payslips/${s.id}/download', 'slip_${s.nik}_${s.period}.pdf')">Unduh PDF</button>
                            <button class="btn-sm btn-paid" onclick="sendPayslipEmail(${s.id})">Kirim Email</button>
                        </td>
                    </tr>
                `).join('')
                : '<tr><td colspan="6" class="empty-cell">Belum ada slip gaji yang dibuat.</td></tr>';
        }
    }

    // 2. Arsip Dokumen
    if (allowedTabs.includes('archive')) {
        const docRes = await apiFetch('/api/archive');
        if (docRes.ok) {
            const docs = await docRes.json();
            snapshot.docs = docs;
            document.getElementById('statDocs').textContent = docs.length;
            document.getElementById('archiveTable').innerHTML = docs.length
                ? docs.map(d => `
                    <tr>
                        <td>${d.title}</td>
                        <td>${d.category}</td>
                        <td>${d.file_name}</td>
                        <td>${new Date(d.uploaded_at).toLocaleDateString('id-ID')}</td>
                        <td><button class="btn-sm" onclick="downloadProtectedFile('/api/archive/download/${d.id}', '${d.file_name}')">Unduh</button></td>
                    </tr>
                `).join('')
                : '<tr><td colspan="5" class="empty-cell">Belum ada dokumen arsip.</td></tr>';
        }
    }

    // 3. Stok Barang
    if (allowedTabs.includes('inventory')) {
        const invRes = await apiFetch('/api/inventory/items');
        if (invRes.ok) {
            const items = await invRes.json();
            snapshot.items = items;
            const lowStockCount = items.filter(i => Number(i.stock) <= Number(i.min_stock)).length;
            document.getElementById('statLowStock').textContent = lowStockCount;

            document.getElementById('movItemSelect').innerHTML = '<option value="">-- Pilih Barang --</option>' +
                items.map(i => `<option value="${i.id}">${i.sku} - ${i.item_name} (Stok: ${i.stock} ${i.unit})</option>`).join('');

            document.getElementById('inventoryTable').innerHTML = items.length
                ? items.map(i => `
                    <tr>
                        <td>${i.sku}</td>
                        <td>${i.item_name}</td>
                        <td><strong>${i.stock}</strong> ${i.unit}</td>
                        <td>${i.min_stock} ${i.unit}</td>
                        <td>
                            <button class="btn-sm" onclick="moveStock(${i.id}, 'IN')">+1 Masuk</button>
                            <button class="btn-sm btn-out" onclick="moveStock(${i.id}, 'OUT')">-1 Keluar</button>
                        </td>
                    </tr>
                `).join('')
                : '<tr><td colspan="5" class="empty-cell">Belum ada data barang.</td></tr>';
        }

        const movRes = await apiFetch('/api/inventory/movements');
        if (movRes.ok) {
            const movements = await movRes.json();
            document.getElementById('movementTable').innerHTML = movements.length
                ? movements.map(m => `
                    <tr>
                        <td>${new Date(m.created_at).toLocaleString('id-ID')}</td>
                        <td>${m.sku}</td>
                        <td>${m.item_name}</td>
                        <td><strong class="${m.type === 'OUT' ? 'danger' : ''}">${m.type}</strong></td>
                        <td>${m.quantity} ${m.unit}</td>
                        <td>${m.notes || '-'}</td>
                    </tr>
                `).join('')
                : '<tr><td colspan="6" class="empty-cell">Belum ada mutasi stok.</td></tr>';
        }
    }

    // 4. Invoices
    if (allowedTabs.includes('invoices')) {
        const billRes = await apiFetch('/api/invoices');
        if (billRes.ok) {
            const invoices = await billRes.json();
            snapshot.invoices = invoices;
            const unpaidCount = invoices.filter(v => v.status !== 'paid').length;
            document.getElementById('statUnpaid').textContent = unpaidCount;
            document.getElementById('invoiceTable').innerHTML = invoices.length
                ? invoices.map(v => `
                    <tr>
                        <td>${v.invoice_number}</td>
                        <td>${v.customer_name}</td>
                        <td>${new Date(v.due_date).toLocaleDateString('id-ID')}</td>
                        <td>${rupiah(v.total_amount)}</td>
                        <td><strong>${String(v.status || '').toUpperCase()}</strong></td>
                        <td>
                            ${v.status !== 'paid' ? `<button class="btn-sm btn-paid" onclick="markPaid(${v.id})">Tandai Lunas</button>` : 'Selesai'}
                        </td>
                    </tr>
                `).join('')
                : '<tr><td colspan="6" class="empty-cell">Belum ada invoice customer.</td></tr>';
        }
    }

    // 5. System Logs (khusus superadmin)
    if (allowedTabs.includes('logs')) {
        await loadSystemLogs();
    }

    renderDashboardInsights(snapshot);
}

// Submit Slip Gaji
document.getElementById('payslipForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const res = await apiFetch('/api/hris/payslips/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            employee_id: document.getElementById('empSelect').value,
            period: document.getElementById('payPeriod').value,
            deductions: document.getElementById('payDeductions').value
        })
    });
    const data = await res.json();
    document.getElementById('payslipMsg').textContent = data.message || data.error;
    if (res.ok) loadAll();
});

// Kirim Slip Gaji via Email
window.sendPayslipEmail = async (id) => {
    const res = await apiFetch(`/api/hris/payslips/${id}/send-email`, { method: 'POST' });
    const data = await res.json();
    alert(data.message || data.error);
    if (res.ok) loadAll();
};

// Submit Arsip Dokumen
document.getElementById('archiveForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const formData = new FormData();
    formData.append('title', document.getElementById('docTitle').value);
    formData.append('category', document.getElementById('docCategory').value);
    formData.append('file', document.getElementById('docFile').files[0]);

    const res = await apiFetch('/api/archive/upload', { method: 'POST', body: formData });
    if (res.ok) {
        document.getElementById('archiveForm').reset();
        document.getElementById('archiveMsg').textContent = 'Dokumen berhasil diarsipkan.';
        loadAll();
    } else {
        const data = await res.json();
        alert(data.error || 'Gagal mengunggah dokumen.');
    }
});

// Submit Master Barang
document.getElementById('itemForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const res = await apiFetch('/api/inventory/items', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            sku: document.getElementById('itemSku').value,
            item_name: document.getElementById('itemName').value,
            unit: document.getElementById('itemUnit').value,
            stock: document.getElementById('itemStock').value,
            min_stock: document.getElementById('itemMinStock').value
        })
    });
    const data = await res.json();
    if (!res.ok) return alert(data.error);
    document.getElementById('itemForm').reset();
    loadAll();
});

// Submit Mutasi Stok Manual
document.getElementById('movementForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const res = await apiFetch('/api/inventory/movements', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            item_id: document.getElementById('movItemSelect').value,
            type: document.getElementById('movType').value,
            quantity: document.getElementById('movQty').value,
            notes: document.getElementById('movNotes').value
        })
    });
    const data = await res.json();
    if (!res.ok) {
        alert(data.error);
        return;
    }
    document.getElementById('movementForm').reset();
    document.getElementById('movMsg').textContent = `Mutasi ${data.type} (${data.quantity}) untuk ${data.item_name} berhasil dicatat.`;
    loadAll();
});

// Update Stok Cepat (+1 / -1)
window.moveStock = async (item_id, type) => {
    const res = await apiFetch('/api/inventory/movements', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ item_id, type, quantity: 1, notes: 'Update cepat dashboard' })
    });
    const data = await res.json();
    if (!res.ok) alert(data.error);
    loadAll();
};

// Submit Invoice
document.getElementById('invoiceForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const res = await apiFetch('/api/invoices', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            customer_name: document.getElementById('invCustomer').value,
            customer_email: document.getElementById('invEmail').value,
            issue_date: document.getElementById('invIssue').value,
            due_date: document.getElementById('invDue').value,
            total_amount: document.getElementById('invAmount').value
        })
    });
    if (!res.ok) {
        const data = await res.json();
        return alert(data.error || 'Gagal membuat invoice.');
    }
    document.getElementById('invoiceForm').reset();
    loadAll();
});

// Tandai Invoice Lunas
window.markPaid = async (id) => {
    const res = await apiFetch(`/api/invoices/${id}/status`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'paid' })
    });
    if (!res.ok) {
        const data = await res.json();
        return alert(data.error || 'Gagal memperbarui status invoice.');
    }
    loadAll();
};

// Inisialisasi status login saat halaman dibuka
(async function init() {
    initSidebarState();
    await checkHealth();
    const token = getToken();
    const savedUser = getCurrentUser();
    if (!token || !savedUser) {
        showLoginScreen();
        return;
    }

    const meRes = await apiFetch('/api/auth/me');
    if (!meRes.ok) {
        clearSession();
        showLoginScreen('Sesi berakhir, silakan login kembali.');
        return;
    }

    showAppScreen(savedUser);
    await loadAll();
})();