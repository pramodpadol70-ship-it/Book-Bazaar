console.log("✅ Admin Panel Loaded!");

let adminId = null;
let adminName = null;

// ==================== UTILITY FUNCTIONS ====================
function showToast(message, type = 'success') {
  const toast = document.getElementById('adminToast');
  toast.textContent = message;
  toast.className = `toast show ${type}`;
  setTimeout(() => toast.classList.remove('show'), 3000);
}

function formatDate(dateString) {
  if (!dateString) return 'N/A';
  const date = new Date(dateString);
  return date.toLocaleDateString('en-IN', { 
    year: 'numeric', 
    month: 'short', 
    day: 'numeric' 
  });
}

function formatDateTime(dateString) {
  if (!dateString) return 'N/A';
  const date = new Date(dateString);
  return date.toLocaleString('en-IN');
}

// ==================== NAVIGATION ====================
function showSection(sectionName) {
  // Hide all sections
  document.querySelectorAll('.content-section').forEach(section => {
    section.style.display = 'none';
  });
  
  // Show selected section
  document.getElementById(sectionName).style.display = 'block';
  
  // Update nav items
  document.querySelectorAll('.nav-item').forEach(item => {
    item.classList.remove('active');
  });
  event.target.closest('.nav-item').classList.add('active');
  
  // Update title
  const titles = {
    'dashboard': 'Dashboard',
    'users': 'User Management',
    'books': 'Book Management',
    'rentals': 'Rental Management',
    'payments': 'Payment Management',
    'analytics': 'Analytics & Reports',
    'reports': 'User Reports',
    'settings': 'Site Settings',
    'logs': 'Activity Logs'
  };
  document.getElementById('sectionTitle').textContent = titles[sectionName];
  
  // Load data for section
  loadSectionData(sectionName);
}

function loadSectionData(section) {
  switch(section) {
    case 'dashboard':
      loadDashboard();
      break;
    case 'users':
      loadUsers();
      break;
    case 'books':
      loadBooks();
      break;
    case 'rentals':
      loadRentals();
      break;
    case 'payments':
      loadPayments();
      break;
    case 'analytics':
      loadAnalytics();
      break;
    case 'reports':
      loadReports();
      break;
    case 'settings':
      loadSettings();
      break;
    case 'logs':
      loadLogs();
      break;
  }
}

// ==================== ADMIN LOGIN ====================
document.addEventListener('DOMContentLoaded', () => {
  const loginForm = document.getElementById('adminLoginForm');
  
  loginForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    
    const email = document.getElementById('adminEmail').value;
    const password = document.getElementById('adminPassword').value;
    
    try {
      const res = await fetch('http://127.0.0.1:5000/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password })
      });
      
      const data = await res.json();
      
      if (res.ok) {
        adminId = data.admin_id;
        adminName = data.name;
        
        document.getElementById('adminLogin').style.display = 'none';
        document.getElementById('adminPanel').style.display = 'grid';
        document.getElementById('adminName').textContent = data.name;
        
        showToast(data.message, 'success');
        loadDashboard();
      } else {
        showToast(data.message, 'error');
      }
    } catch (err) {
      console.error('Login error:', err);
      showToast('Connection error!', 'error');
    }
  });
});

// ==================== LOGOUT ====================
function adminLogout() {
  if (confirm('Are you sure you want to logout?')) {
    adminId = null;
    adminName = null;
    document.getElementById('adminPanel').style.display = 'none';
    document.getElementById('adminLogin').style.display = 'flex';
    document.getElementById('adminLoginForm').reset();
    showToast('Logged out successfully', 'success');
  }
}

// ==================== LOAD DASHBOARD ====================
async function loadDashboard() {
  try {
    const res = await fetch(`http://127.0.0.1:5000/admin/dashboard?admin_id=${adminId}`);
    const stats = await res.json();
    
    document.getElementById('statTotalUsers').textContent = stats.total_users;
    document.getElementById('statTotalBooks').textContent = stats.total_books;
    document.getElementById('statActiveRentals').textContent = stats.active_rentals;
    document.getElementById('statTotalRevenue').textContent = `₹${stats.total_revenue.toFixed(2)}`;
    
    document.getElementById('quickActiveUsers').textContent = stats.active_users;
    document.getElementById('quickBlockedUsers').textContent = stats.blocked_users;
    document.getElementById('quickAvailableBooks').textContent = stats.available_books;
    document.getElementById('quickOverdueRentals').textContent = stats.overdue_rentals;
    document.getElementById('quickPendingReports').textContent = stats.pending_reports;
    
    // Load analytics for charts
    loadMiniAnalytics();
  } catch (err) {
    console.error('Dashboard error:', err);
    showToast('Error loading dashboard', 'error');
  }
}

async function loadMiniAnalytics() {
  try {
    const res = await fetch(`http://127.0.0.1:5000/admin/analytics?admin_id=${adminId}`);
    const data = await res.json();
    
    // Display monthly revenue chart (simple text version)
    const revenueChart = document.getElementById('revenueChart');
    revenueChart.innerHTML = '';
    
    data.monthly_revenue.slice(0, 6).forEach(month => {
      const bar = document.createElement('div');
      bar.style.cssText = `
        display: flex;
        justify-content: space-between;
        padding: 10px;
        margin: 8px 0;
        background: linear-gradient(90deg, #667eea ${(month.revenue / Math.max(...data.monthly_revenue.map(m => m.revenue))) * 100}%, #f0f0f0 0%);
        border-radius: 8px;
      `;
      bar.innerHTML = `<span>${month.month}</span><strong>₹${month.revenue.toFixed(2)}</strong>`;
      revenueChart.appendChild(bar);
    });
  } catch (err) {
    console.error('Analytics error:', err);
  }
}

// ==================== LOAD USERS ====================
async function loadUsers() {
  try {
    const res = await fetch(`http://127.0.0.1:5000/admin/users?admin_id=${adminId}`);
    const users = await res.json();
    
    const tbody = document.getElementById('usersTableBody');
    tbody.innerHTML = '';
    
    users.forEach(user => {
      const tr = document.createElement('tr');
      tr.innerHTML = `
        <td>${user.id}</td>
        <td>${user.name}</td>
        <td>${user.email}</td>
        <td>${user.phone || 'N/A'}</td>
        <td>${user.location || 'N/A'}</td>
        <td><span class="badge ${user.is_blocked ? 'blocked' : 'active'}">
          ${user.is_blocked ? 'Blocked' : 'Active'}
        </span></td>
        <td>${formatDate(user.created_at)}</td>
        <td>
          ${!user.is_blocked ? 
            `<button class="btn-action block" onclick="blockUser(${user.id})">Block</button>` :
            `<button class="btn-action unblock" onclick="unblockUser(${user.id})">Unblock</button>`
          }
          <button class="btn-action delete" onclick="deleteUser(${user.id})">Delete</button>
        </td>
      `;
      tbody.appendChild(tr);
    });
  } catch (err) {
    console.error('Load users error:', err);
    showToast('Error loading users', 'error');
  }
}

async function blockUser(userId) {
  if (!confirm('Block this user?')) return;
  
  try {
    const res = await fetch(`http://127.0.0.1:5000/admin/user/${userId}/block`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ admin_id: adminId })
    });
    
    const data = await res.json();
    showToast(data.message, res.ok ? 'success' : 'error');
    
    if (res.ok) loadUsers();
  } catch (err) {
    showToast('Connection error', 'error');
  }
}

async function unblockUser(userId) {
  if (!confirm('Unblock this user?')) return;
  
  try {
    const res = await fetch(`http://127.0.0.1:5000/admin/user/${userId}/unblock`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ admin_id: adminId })
    });
    
    const data = await res.json();
    showToast(data.message, res.ok ? 'success' : 'error');
    
    if (res.ok) loadUsers();
  } catch (err) {
    showToast('Connection error', 'error');
  }
}

async function deleteUser(userId) {
  if (!confirm('Delete this user? This action cannot be undone!')) return;
  
  try {
    const res = await fetch(`http://127.0.0.1:5000/admin/user/${userId}/delete?admin_id=${adminId}`, {
      method: 'DELETE'
    });
    
    const data = await res.json();
    showToast(data.message, res.ok ? 'success' : 'error');
    
    if (res.ok) {
      loadUsers();
      loadDashboard();
    }
  } catch (err) {
    showToast('Connection error', 'error');
  }
}

// ==================== LOAD BOOKS ====================
async function loadBooks() {
  try {
    const res = await fetch(`http://127.0.0.1:5000/admin/books?admin_id=${adminId}`);
    const books = await res.json();
    
    const tbody = document.getElementById('booksTableBody');
    tbody.innerHTML = '';
    
    books.forEach(book => {
      const tr = document.createElement('tr');
      tr.innerHTML = `
        <td>${book.id}</td>
        <td>${book.title}</td>
        <td>${book.author}</td>
        <td>${book.genre || 'N/A'}</td>
        <td>${book.owner_name}</td>
        <td>₹${book.rent_amount}</td>
        <td><span class="badge ${book.is_available ? 'available' : 'rented'}">
          ${book.is_available ? 'Available' : 'Rented'}
        </span></td>
        <td>${formatDate(book.created_at)}</td>
        <td>
          <button class="btn-action delete" onclick="deleteBook(${book.id})">Delete</button>
        </td>
      `;
      tbody.appendChild(tr);
    });
  } catch (err) {
    console.error('Load books error:', err);
    showToast('Error loading books', 'error');
  }
}

async function deleteBook(bookId) {
  if (!confirm('Delete this book?')) return;
  
  try {
    const res = await fetch(`http://127.0.0.1:5000/admin/book/${bookId}/delete?admin_id=${adminId}`, {
      method: 'DELETE'
    });
    
    const data = await res.json();
    showToast(data.message, res.ok ? 'success' : 'error');
    
    if (res.ok) {
      loadBooks();
      loadDashboard();
    }
  } catch (err) {
    showToast('Connection error', 'error');
  }
}

// ==================== LOAD RENTALS ====================
async function loadRentals() {
  try {
    const res = await fetch(`http://127.0.0.1:5000/admin/rentals?admin_id=${adminId}`);
    const rentals = await res.json();
    
    const tbody = document.getElementById('rentalsTableBody');
    tbody.innerHTML = '';
    
    rentals.forEach(rental => {
      const tr = document.createElement('tr');
      tr.innerHTML = `
        <td>${rental.id}</td>
        <td>${rental.book_title}</td>
        <td>${rental.renter_name}</td>
        <td>${rental.owner_name}</td>
        <td>₹${rental.rent_amount}</td>
        <td>${formatDate(rental.rented_on)}</td>
        <td>${formatDate(rental.due_date)}</td>
        <td><span class="badge ${rental.status}">${rental.status}</span></td>
        <td><span class="badge ${rental.payment_status}">${rental.payment_status}</span></td>
      `;
      tbody.appendChild(tr);
    });
  } catch (err) {
    console.error('Load rentals error:', err);
    showToast('Error loading rentals', 'error');
  }
}

// ==================== LOAD PAYMENTS ====================
async function loadPayments() {
  try {
    const res = await fetch(`http://127.0.0.1:5000/admin/payments?admin_id=${adminId}`);
    const payments = await res.json();
    
    const tbody = document.getElementById('paymentsTableBody');
    tbody.innerHTML = '';
    
    payments.forEach(payment => {
      const tr = document.createElement('tr');
      tr.innerHTML = `
        <td>${payment.id}</td>
        <td>${payment.user_name}</td>
        <td>${payment.book_title}</td>
        <td>₹${payment.amount}</td>
        <td>${payment.payment_method}</td>
        <td>${payment.transaction_id || 'N/A'}</td>
        <td><span class="badge ${payment.payment_status}">${payment.payment_status}</span></td>
        <td>${formatDateTime(payment.payment_date)}</td>
      `;
      tbody.appendChild(tr);
    });
  } catch (err) {
    console.error('Load payments error:', err);
    showToast('Error loading payments', 'error');
  }
}

// ==================== LOAD ANALYTICS ====================
async function loadAnalytics() {
  try {
    const res = await fetch(`http://127.0.0.1:5000/admin/analytics?admin_id=${adminId}`);
    const data = await res.json();
    
    // Popular Books
    const popularBooks = document.getElementById('popularBooksList');
    popularBooks.innerHTML = '<div class="analytics-list">';
    data.popular_books.forEach((book, index) => {
      popularBooks.innerHTML += `
        <div class="analytics-item">
          <div>
            <strong>${index + 1}. ${book.title}</strong><br>
            <small>by ${book.author} • ${book.rental_count} rentals</small>
          </div>
          <strong style="color: #2ecc71;">₹${(book.avg_rent || 0).toFixed(2)}</strong>
        </div>
      `;
    });
    popularBooks.innerHTML += '</div>';
    
    // Top Users
    const topUsers = document.getElementById('topUsersList');
    topUsers.innerHTML = '<div class="analytics-list">';
    data.top_users.slice(0, 10).forEach((user, index) => {
      topUsers.innerHTML += `
        <div class="analytics-item">
          <div>
            <strong>${index + 1}. ${user.name}</strong><br>
            <small>${user.books_owned} books • ${user.books_rented} rentals</small>
          </div>
          <strong style="color: #3498db;">₹${user.earnings.toFixed(2)}</strong>
        </div>
      `;
    });
    topUsers.innerHTML += '</div>';
    
    // Genre Stats
    const genreStats = document.getElementById('genreStatsList');
    genreStats.innerHTML = '<div class="analytics-list">';
    data.genre_stats.forEach(genre => {
      genreStats.innerHTML += `
        <div class="analytics-item">
          <div>
            <strong>${genre.genre || 'Uncategorized'}</strong><br>
            <small>${genre.total_books} books • ${genre.total_rentals} rentals</small>
          </div>
          <strong style="color: #9b59b6;">₹${genre.total_revenue.toFixed(2)}</strong>
        </div>
      `;
    });
    genreStats.innerHTML += '</div>';
    
  } catch (err) {
    console.error('Load analytics error:', err);
    showToast('Error loading analytics', 'error');
  }
}

// ==================== LOAD REPORTS ====================
async function loadReports() {
  try {
    const res = await fetch(`http://127.0.0.1:5000/admin/reports?admin_id=${adminId}`);
    const reports = await res.json();
    
    const tbody = document.getElementById('reportsTableBody');
    tbody.innerHTML = '';
    
    if (reports.length === 0) {
      tbody.innerHTML = '<tr><td colspan="7" style="text-align:center;">No reports found</td></tr>';
      return;
    }
    
    reports.forEach(report => {
      const tr = document.createElement('tr');
      tr.innerHTML = `
        <td>${report.id}</td>
        <td>${report.reporter_name}</td>
        <td>${report.reported_type}</td>
        <td>${report.reason}</td>
        <td><span class="badge ${report.status}">${report.status}</span></td>
        <td>${formatDate(report.created_at)}</td>
        <td>
          <button class="btn-action view" onclick="alert('Report: ${report.description || 'No description'}')">View</button>
        </td>
      `;
      tbody.appendChild(tr);
    });
  } catch (err) {
    console.error('Load reports error:', err);
    showToast('Error loading reports', 'error');
  }
}

// ==================== LOAD SETTINGS ====================
async function loadSettings() {
  try {
    const res = await fetch(`http://127.0.0.1:5000/admin/settings?admin_id=${adminId}`);
    const settings = await res.json();
    
    settings.forEach(setting => {
      const element = document.getElementById(toCamelCase(setting.setting_key));
      if (element) {
        if (element.type === 'checkbox') {
          element.checked = setting.setting_value === 'true';
        } else {
          element.value = setting.setting_value;
        }
      }
    });
  } catch (err) {
    console.error('Load settings error:', err);
    showToast('Error loading settings', 'error');
  }
}

function toCamelCase(str) {
  return str.replace(/_([a-z])/g, (g) => g[1].toUpperCase());
}

// Save Settings
document.addEventListener('DOMContentLoaded', () => {
  const settingsForm = document.getElementById('settingsForm');
  if (settingsForm) {
    settingsForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      
      const settings = {
        admin_id: adminId,
        site_name: document.getElementById('siteName').value,
        site_email: document.getElementById('siteEmail').value,
        max_rent_duration: document.getElementById('maxRentDuration').value,
        min_rent_amount: document.getElementById('minRentAmount').value,
        commission_percentage: document.getElementById('commissionPercentage').value,
        allow_registrations: document.getElementById('allowRegistrations').checked.toString(),
        maintenance_mode: document.getElementById('maintenanceMode').checked.toString()
      };
      
      try {
        const res = await fetch('http://127.0.0.1:5000/admin/settings', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(settings)
        });
        
        const data = await res.json();
        showToast(data.message, res.ok ? 'success' : 'error');
      } catch (err) {
        showToast('Connection error', 'error');
      }
    });
  }
});

// ==================== LOAD LOGS ====================
async function loadLogs() {
  try {
    const res = await fetch(`http://127.0.0.1:5000/admin/logs?admin_id=${adminId}`);
    const logs = await res.json();
    
    const tbody = document.getElementById('logsTableBody');
    tbody.innerHTML = '';
    
    logs.forEach(log => {
      const tr = document.createElement('tr');
      tr.innerHTML = `
        <td>${log.id}</td>
        <td>${log.admin_name}</td>
        <td>${log.action}</td>
        <td>${log.target_type} #${log.target_id || 'N/A'}</td>
        <td>${log.description}</td>
        <td>${formatDateTime(log.created_at)}</td>
      `;
      tbody.appendChild(tr);
    });
  } catch (err) {
    console.error('Load logs error:', err);
    showToast('Error loading logs', 'error');
  }
}

// ==================== SEARCH FUNCTIONALITY ====================
document.addEventListener('DOMContentLoaded', () => {
  // User search
  const userSearch = document.getElementById('userSearch');
  if (userSearch) {
    userSearch.addEventListener('input', (e) => {
      const searchTerm = e.target.value.toLowerCase();
      const rows = document.querySelectorAll('#usersTableBody tr');
      rows.forEach(row => {
        const text = row.textContent.toLowerCase();
        row.style.display = text.includes(searchTerm) ? '' : 'none';
      });
    });
  }
  
  // Similar for other search boxes
  ['bookSearch', 'rentalSearch', 'paymentSearch'].forEach(id => {
    const searchBox = document.getElementById(id);
    if (searchBox) {
      searchBox.addEventListener('input', (e) => {
        const searchTerm = e.target.value.toLowerCase();
        const tableId = id.replace('Search', 's') + 'TableBody';
        const rows = document.querySelectorAll(`#${tableId} tr`);
        rows.forEach(row => {
          const text = row.textContent.toLowerCase();
          row.style.display = text.includes(searchTerm) ? '' : 'none';
        });
      });
    }
  });
});