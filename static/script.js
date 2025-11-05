console.log("✅ Enhanced Book Bazaar Loaded!");

// Global variables
let loggedInUserId = null;
let loggedInUserName = null;
let loggedInUserLocation = null;
let allBooks = [];
let socket = null;
let currentChatUser = null;
let currentBookForRent = null;

// ==================== SOCKET.IO ====================
function initializeSocket() {
  socket = io('http://127.0.0.1:5000');
  
  socket.on('connect', () => {
    console.log('Socket connected!');
    if (loggedInUserId) {
      socket.emit('join', { user_id: loggedInUserId });
    }
  });
  
  socket.on('new_message', (data) => {
    if (data.sender_id === currentChatUser || data.receiver_id === currentChatUser) {
      loadChatMessages(currentChatUser);
    }
    updateMessageBadge();
  });
}

// ==================== UTILITY FUNCTIONS ====================
function showToast(message, type = 'success') {
  const toast = document.getElementById('toast');
  toast.textContent = message;
  toast.className = `toast show ${type}`;
  setTimeout(() => toast.classList.remove('show'), 3000);
}

function showLogin() {
  document.getElementById('loginForm').style.display = 'block';
  document.getElementById('signupForm').style.display = 'none';
  document.querySelectorAll('.tab-btn')[0].classList.add('active');
  document.querySelectorAll('.tab-btn')[1].classList.remove('active');
}

function showSignup() {
  document.getElementById('loginForm').style.display = 'none';
  document.getElementById('signupForm').style.display = 'block';
  document.querySelectorAll('.tab-btn')[0].classList.remove('active');
  document.querySelectorAll('.tab-btn')[1].classList.add('active');
}

function scrollToTop() {
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

window.addEventListener('scroll', () => {
  const scrollTop = document.getElementById('scrollTop');
  scrollTop.classList.toggle('show', window.pageYOffset > 300);
});

// ==================== SEARCH & FILTER ====================
function searchBooks() {
  const searchTerm = document.getElementById('searchInput').value.toLowerCase().trim();
  
  if (!searchTerm) {
    displayBooks(allBooks);
    return;
  }
  
  const filtered = allBooks.filter(book =>
    book.title.toLowerCase().includes(searchTerm) ||
    book.author.toLowerCase().includes(searchTerm) ||
    (book.genre && book.genre.toLowerCase().includes(searchTerm)) ||
    (book.location && book.location.toLowerCase().includes(searchTerm))
  );
  
  displayBooks(filtered);
  showToast(filtered.length ? `Found ${filtered.length} book(s)` : 'No books found', filtered.length ? 'success' : 'error');
}

function filterBooks(genre) {
  const buttons = document.querySelectorAll('.filter-btn');
  buttons.forEach(btn => btn.classList.remove('active'));
  event.target.classList.add('active');
  
  if (genre === 'all') {
    displayBooks(allBooks);
  } else {
    const filtered = allBooks.filter(book =>
      book.genre && book.genre.toLowerCase() === genre.toLowerCase()
    );
    displayBooks(filtered);
  }
}

// ==================== DISPLAY BOOKS ====================
function displayBooks(books) {
  const bookGrid = document.getElementById('bookGrid');
  bookGrid.innerHTML = '';
  
  if (books.length === 0) {
    bookGrid.innerHTML = '<p style="text-align:center;color:#666;grid-column:1/-1;">No books available.</p>';
    return;
  }
  
  books.forEach(book => {
    const bookCard = document.createElement('div');
    bookCard.classList.add('book-card');
    
    const isOwnBook = book.owner_id === loggedInUserId;
    
    bookCard.innerHTML = `
      <img src="${book.cover_url || 'https://via.placeholder.com/180x240?text=No+Cover'}" 
           alt="${book.title}" 
           onerror="this.src='https://via.placeholder.com/180x240?text=No+Cover'">
      <h3>${book.title}</h3>
      <p><i class="fas fa-pen"></i> ${book.author}</p>
      <p><i class="fas fa-tag"></i> ${book.genre || 'Uncategorized'}</p>
      <p class="rent-amount"><i class="fas fa-rupee-sign"></i> ${book.rent_amount}/- for ${book.rent_duration_days} days</p>
      <p><i class="fas fa-map-marker-alt"></i> ${book.location}</p>
      ${!isOwnBook ? `
        <button class="btn-success" onclick="showBookDetails(${book.id})">
          <i class="fas fa-book-reader"></i> Rent Now
        </button>
      ` : `
        <span class="own-book-badge"><i class="fas fa-check-circle"></i> Your Book</span>
      `}
    `;
    
    bookGrid.appendChild(bookCard);
  });
}

// ==================== BOOK DETAILS MODAL ====================
function showBookDetails(bookId) {
  if (!loggedInUserId) {
    showToast('Please login to rent books!', 'error');
    window.location.href = '#home';
    return;
  }
  
  const book = allBooks.find(b => b.id === bookId);
  if (!book) return;
  
  currentBookForRent = book;
  
  const content = document.getElementById('bookDetailsContent');
  content.innerHTML = `
    <div class="book-details">
      <img src="${book.cover_url || 'https://via.placeholder.com/200x280'}" alt="${book.title}">
      <div class="book-info">
        <h2>${book.title}</h2>
        <p><i class="fas fa-pen"></i> <strong>Author:</strong> ${book.author}</p>
        <p><i class="fas fa-tag"></i> <strong>Genre:</strong> ${book.genre || 'N/A'}</p>
        <p><i class="fas fa-user"></i> <strong>Owner:</strong> ${book.owner_name}</p>
        <p><i class="fas fa-map-marker-alt"></i> <strong>Location:</strong> ${book.location}</p>
        <p class="rent-highlight"><i class="fas fa-rupee-sign"></i> <strong>Rent:</strong> ₹${book.rent_amount} for ${book.rent_duration_days} days</p>
        ${book.description ? `<p><strong>Description:</strong> ${book.description}</p>` : ''}
        
        <div class="action-buttons">
          <button class="btnn" onclick="initiateRental(${book.id})">
            <i class="fas fa-check-circle"></i> Proceed to Rent
          </button>
          <button class="btn-chat" onclick="openChat(${book.owner_id}, '${book.owner_name}', ${book.id})">
            <i class="fas fa-comment"></i> Chat with Owner
          </button>
        </div>
      </div>
    </div>
  `;
  
  document.getElementById('bookModal').style.display = 'flex';
}

function closeBookModal() {
  document.getElementById('bookModal').style.display = 'none';
  currentBookForRent = null;
}

// ==================== RENTAL PROCESS ====================
async function initiateRental(bookId) {
  const book = allBooks.find(b => b.id === bookId);
  if (!book) return;
  
  closeBookModal();
  showPaymentModal(book);
}

function showPaymentModal(book) {
  const content = document.getElementById('paymentContent');
  content.innerHTML = `
    <div class="payment-details">
      <h3>${book.title}</h3>
      <p class="payment-amount">Amount: ₹${book.rent_amount}</p>
      <p>Duration: ${book.rent_duration_days} days</p>
      
      <div class="payment-methods">
        <h4>Select Payment Method:</h4>
        <label class="payment-option">
          <input type="radio" name="payment" value="online" checked>
          <span><i class="fas fa-credit-card"></i> Online Payment (UPI/Card)</span>
        </label>
        <label class="payment-option">
          <input type="radio" name="payment" value="cash">
          <span><i class="fas fa-money-bill"></i> Cash on Delivery</span>
        </label>
      </div>
      
      <button class="btnn" onclick="processRental(${book.id})">
        <i class="fas fa-check"></i> Confirm & Pay
      </button>
    </div>
  `;
  
  document.getElementById('paymentModal').style.display = 'flex';
}

function closePaymentModal() {
  document.getElementById('paymentModal').style.display = 'none';
}

async function processRental(bookId) {
  const paymentMethod = document.querySelector('input[name="payment"]:checked').value;
  
  try {
    showToast('Processing rental...', 'success');
    
    // Create rental
    const rentalRes = await fetch('http://127.0.0.1:5000/rent', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        user_id: loggedInUserId,
        book_id: bookId,
        payment_method: paymentMethod
      })
    });
    
    const rentalData = await rentalRes.json();
    
    if (!rentalRes.ok) {
      showToast(rentalData.message, 'error');
      return;
    }
    
    // Process payment if online
    if (paymentMethod === 'online') {
      const paymentRes = await fetch('http://127.0.0.1:5000/process_payment', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          rental_id: rentalData.rental_id,
          payment_method: 'online'
        })
      });
      
      const paymentData = await paymentRes.json();
      
      if (paymentRes.ok) {
        showToast(`Payment successful! Transaction ID: ${paymentData.transaction_id}`, 'success');
      }
    } else {
      showToast('Rental confirmed! Pay cash on delivery.', 'success');
    }
    
    closePaymentModal();
    fetchBooks();
    fetchRentals();
    fetchStats();
    
    setTimeout(() => window.location.href = '#my-rentals', 1500);
    
  } catch (err) {
    console.error('Rental error:', err);
    showToast('Error processing rental!', 'error');
  }
}

// ==================== MESSAGING ====================
function openChat(ownerId, ownerName, bookId = null) {
  if (!loggedInUserId) {
    showToast('Please login to chat!', 'error');
    return;
  }
  
  closeBookModal();
  currentChatUser = ownerId;
  
  document.getElementById('messages').style.display = 'block';
  document.getElementById('browse').style.display = 'none';
  
  document.getElementById('chatHeader').innerHTML = `
    <h3><i class="fas fa-user-circle"></i> ${ownerName}</h3>
  `;
  
  document.getElementById('chatInputContainer').style.display = 'flex';
  
  loadChatMessages(ownerId);
  loadConversations();
  
  window.location.href = '#messages';
}

async function loadConversations() {
  try {
    const res = await fetch(`http://127.0.0.1:5000/conversations/${loggedInUserId}`);
    const conversations = await res.json();
    
    const content = document.getElementById('conversationsContent');
    content.innerHTML = '';
    
    if (conversations.length === 0) {
      content.innerHTML = '<p>No conversations yet</p>';
      return;
    }
    
    conversations.forEach(conv => {
      const div = document.createElement('div');
      div.classList.add('conversation-item');
      div.innerHTML = `
        <i class="fas fa-user-circle"></i>
        <div>
          <h4>${conv.other_user_name}</h4>
          <small>${new Date(conv.last_message_time).toLocaleString()}</small>
        </div>
      `;
      div.onclick = () => {
        currentChatUser = conv.other_user_id;
        document.getElementById('chatHeader').innerHTML = `<h3><i class="fas fa-user-circle"></i> ${conv.other_user_name}</h3>`;
        document.getElementById('chatInputContainer').style.display = 'flex';
        loadChatMessages(conv.other_user_id);
      };
      content.appendChild(div);
    });
  } catch (err) {
    console.error('Load conversations error:', err);
  }
}

async function loadChatMessages(otherUserId) {
  try {
    const res = await fetch(`http://127.0.0.1:5000/messages/${loggedInUserId}`);
    const allMessages = await res.json();
    
    const chatMessages = allMessages.filter(m =>
      (m.sender_id === loggedInUserId && m.receiver_id === otherUserId) ||
      (m.sender_id === otherUserId && m.receiver_id === loggedInUserId)
    );
    
    const container = document.getElementById('chatMessages');
    container.innerHTML = '';
    
    if (chatMessages.length === 0) {
      container.innerHTML = '<p style="text-align:center;color:#999;">No messages yet. Start the conversation!</p>';
      return;
    }
    
    chatMessages.reverse().forEach(msg => {
      const div = document.createElement('div');
      div.classList.add('message', msg.sender_id === loggedInUserId ? 'sent' : 'received');
      div.innerHTML = `
        <p>${msg.message}</p>
        <small>${new Date(msg.sent_at).toLocaleString()}</small>
      `;
      container.appendChild(div);
    });
    
    container.scrollTop = container.scrollHeight;
  } catch (err) {
    console.error('Load messages error:', err);
  }
}

async function sendMessage() {
  const input = document.getElementById('messageInput');
  const message = input.value.trim();
  
  if (!message || !currentChatUser) return;
  
  try {
    const res = await fetch('http://127.0.0.1:5000/send_message', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        sender_id: loggedInUserId,
        receiver_id: currentChatUser,
        message: message
      })
    });
    
    if (res.ok) {
      input.value = '';
      loadChatMessages(currentChatUser);
    }
  } catch (err) {
    console.error('Send message error:', err);
    showToast('Failed to send message', 'error');
  }
}

async function updateMessageBadge() {
  try {
    const res = await fetch(`http://127.0.0.1:5000/messages/${loggedInUserId}`);
    const messages = await res.json();
    const unread = messages.filter(m => !m.is_read && m.receiver_id === loggedInUserId);
    
    const badge = document.getElementById('msgBadge');
    badge.textContent = unread.length;
    badge.style.display = unread.length > 0 ? 'inline' : 'none';
  } catch (err) {
    console.error('Update badge error:', err);
  }
}

// ==================== AUTH ====================
document.addEventListener('DOMContentLoaded', () => {
  initializeSocket();
  fetchStats();
  fetchBooks();
  
  // Signup
  document.getElementById('signupForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    
    const data = {
      name: document.getElementById('name').value,
      email: document.getElementById('email').value,
      password: document.getElementById('password').value,
      phone: document.getElementById('phone').value,
      location: document.getElementById('signupLocation').value
    };
    
    try {
      const res = await fetch('http://127.0.0.1:5000/signup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data)
      });
      
      const result = await res.json();
      showToast(result.message, res.ok ? 'success' : 'error');
      
      if (res.ok) {
        document.getElementById('signupForm').reset();
        showLogin();
      }
    } catch (err) {
      showToast('Connection error!', 'error');
    }
  });
  
  // Login
  document.getElementById('loginForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    
    const email = document.getElementById('loginEmail').value;
    const password = document.getElementById('loginPassword').value;
    
    try {
      const res = await fetch('http://127.0.0.1:5000/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password })
      });
      
      const data = await res.json();
      
      if (res.ok) {
        showToast(data.message, 'success');
        loggedInUserId = data.user_id;
        loggedInUserName = data.name;
        loggedInUserLocation = data.location;
        
        document.getElementById('authForm').style.display = 'none';
        document.getElementById('userInfo').style.display = 'flex';
        document.getElementById('userName').textContent = data.name;
        document.getElementById('messagesLink').style.display = 'block';
        
        if (socket) {
          socket.emit('join', { user_id: loggedInUserId });
        }
        
        fetchBooks();
        fetchRentals();
        updateMessageBadge();
      } else {
        showToast(data.message, 'error');
      }
    } catch (err) {
      showToast('Connection error!', 'error');
    }
  });
  
  // Add Book
  document.getElementById('addBookForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    
    if (!loggedInUserId) {
      showToast('Please login first!', 'error');
      return;
    }
    
    const data = {
      title: document.getElementById('bookTitle').value,
      author: document.getElementById('bookAuthor').value,
      cover_url: document.getElementById('bookCover').value,
      genre: document.getElementById('bookGenre').value,
      description: document.getElementById('bookDescription').value,
      rent_amount: document.getElementById('bookRent').value,
      rent_duration_days: document.getElementById('bookDuration').value,
      location: document.getElementById('bookLocation').value || loggedInUserLocation,
      owner_id: loggedInUserId
    };
    
    try {
      const res = await fetch('http://127.0.0.1:5000/add_book', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data)
      });
      
      const result = await res.json();
      showToast(result.message, res.ok ? 'success' : 'error');
      
      if (res.ok) {
        document.getElementById('addBookForm').reset();
        fetchBooks();
        fetchStats();
        setTimeout(() => window.location.href = '#browse', 1500);
      }
    } catch (err) {
      showToast('Connection error!', 'error');
    }
  });
  
  // Search
  document.getElementById('searchInput').addEventListener('keypress', (e) => {
    if (e.key === 'Enter') searchBooks();
  });
});

// ==================== FETCH DATA ====================
async function fetchBooks() {
  try {
    const res = await fetch('http://127.0.0.1:5000/books');
    allBooks = await res.json();
    displayBooks(allBooks);
  } catch (err) {
    console.error('Fetch books error:', err);
  }
}

async function fetchStats() {
  try {
    const res = await fetch('http://127.0.0.1:5000/stats');
    const stats = await res.json();
    
    document.getElementById('totalBooks').textContent = stats.books;
    document.getElementById('totalUsers').textContent = stats.users;
    document.getElementById('totalRentals').textContent = stats.rentals;
  } catch (err) {
    console.error('Fetch stats error:', err);
  }
}

async function fetchRentals() {
  if (!loggedInUserId) return;
  
  try {
    const res = await fetch(`http://127.0.0.1:5000/rentals/${loggedInUserId}`);
    const rentals = await res.json();
    
    displayRentals(rentals);
  } catch (err) {
    console.error('Fetch rentals error:', err);
  }
}

function displayRentals(rentals) {
  const list = document.getElementById('rentalList');
  list.innerHTML = '';
  
  const active = rentals.filter(r => r.status === 'active');
  
  if (active.length === 0) {
    list.innerHTML = '<p style="text-align:center;color:#666;">No active rentals.</p>';
    return;
  }
  
  active.forEach(r => {
    const div = document.createElement('div');
    div.classList.add('rental-book');
    div.innerHTML = `
      <img src="${r.cover_url || 'https://via.placeholder.com/100x140'}" alt="${r.title}">
      <h3>${r.title}</h3>
      <p><i class="fas fa-pen"></i> ${r.author}</p>
      <p><i class="fas fa-rupee-sign"></i> ₹${r.rent_amount}</p>
      <p><i class="fas fa-calendar"></i> Due: ${r.due_date}</p>
      <p class="payment-status ${r.payment_status}">${r.payment_status.toUpperCase()}</p>
      <button class="btnn" onclick="returnBook(${r.id})">
        <i class="fas fa-undo"></i> Return Book
      </button>
      <button class="btn-chat" onclick="openChat(${r.owner_id}, '${r.owner_name}')">
        <i class="fas fa-comment"></i> Chat with Owner
      </button>
    `;
    list.appendChild(div);
  });
}

async function returnBook(rentalId) {
  if (!confirm('Return this book?')) return;
  
  try {
    const res = await fetch(`http://127.0.0.1:5000/return/${rentalId}`, {
      method: 'POST'
    });
    
    const data = await res.json();
    showToast(data.message, res.ok ? 'success' : 'error');
    
    if (res.ok) {
      fetchRentals();
      fetchBooks();
      fetchStats();
    }
  } catch (err) {
    showToast('Connection error!', 'error');
  }
}

function showRentalTab(tab) {
  const tabs = document.querySelectorAll('.rental-tab');
  tabs.forEach(t => t.classList.remove('active'));
  event.target.classList.add('active');
  
  if (tab === 'rented') {
    fetchRentals();
  } else if (tab === 'mybooks') {
    displayMyBooks();
  }
}

function displayMyBooks() {
  const list = document.getElementById('rentalList');
  const myBooks = allBooks.filter(b => b.owner_id === loggedInUserId);
  
  list.innerHTML = '';
  
  if (myBooks.length === 0) {
    list.innerHTML = '<p style="text-align:center;color:#666;">No books added yet.</p>';
    return;
  }
  
  myBooks.forEach(book => {
    const div = document.createElement('div');
    div.classList.add('rental-book');
    div.innerHTML = `
      <img src="${book.cover_url || 'https://via.placeholder.com/100x140'}" alt="${book.title}">
      <h3>${book.title}</h3>
      <p><i class="fas fa-pen"></i> ${book.author}</p>
      <p><i class="fas fa-rupee-sign"></i> ₹${book.rent_amount}</p>
      <p><i class="fas fa-tag"></i> ${book.genre}</p>
      <p class="${book.is_available ? 'status-available' : 'status-rented'}">
        ${book.is_available ? '✓ Available' : '✗ Rented Out'}
      </p>
    `;
    list.appendChild(div);
  });
}

function logout() {
  loggedInUserId = null;
  loggedInUserName = null;
  showToast('Logged out!', 'success');
  setTimeout(() => window.location.reload(), 1000);
}

// Enter key for message input
document.addEventListener('keypress', (e) => {
  if (e.key === 'Enter' && document.getElementById('messageInput') === document.activeElement) {
    sendMessage();
  }
});