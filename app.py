from flask import Flask, request, jsonify, send_from_directory
from flask_cors import CORS
from flask_socketio import SocketIO, emit, join_room, leave_room
import mysql.connector
import bcrypt
from datetime import date, datetime, timedelta
import os
import secrets

app = Flask(__name__)
app.config['SECRET_KEY'] = 'your-secret-key-here'
CORS(app, resources={r"/*": {"origins": "*"}})
socketio = SocketIO(app, cors_allowed_origins="*")

# ============== DATABASE ==============
def get_db_connection():
    return mysql.connector.connect(
        host="localhost",
        user="root",
        password="Pramod70@",  # Change this
        database="bookbazaar"
    )

def get_cursor():
    db = get_db_connection()
    return db, db.cursor(dictionary=True)

# ============== STATIC FILES ==============
@app.route('/')
def home():
    try:
        with open('templates/index.html', 'r', encoding='utf-8') as f:
            return f.read()
    except FileNotFoundError:
        return "Error: index.html not found!", 404

@app.route('/static/<path:filename>')
def serve_static(filename):
    return send_from_directory('static', filename)

# ============== AUTH ROUTES ==============
@app.route("/signup", methods=["POST"])
def signup():
    db, cur = get_cursor()
    data = request.get_json()
    
    name = data.get("name")
    email = data.get("email")
    password = data.get("password")
    phone = data.get("phone", "")
    location = data.get("location", "")
    
    if not name or not email or not password:
        cur.close()
        db.close()
        return jsonify({"message": "All fields required!"}), 400
    
    hashed = bcrypt.hashpw(password.encode('utf-8'), bcrypt.gensalt()).decode('utf-8')
    
    try:
        cur.execute(
            "INSERT INTO users (name, email, password, phone, location) VALUES (%s, %s, %s, %s, %s)",
            (name, email, hashed, phone, location)
        )
        db.commit()
        return jsonify({"message": "Account created! Please login."}), 200
    except mysql.connector.errors.IntegrityError:
        db.rollback()
        return jsonify({"message": "Email already exists!"}), 400
    except Exception as e:
        db.rollback()
        return jsonify({"message": f"Error: {str(e)}"}), 500
    finally:
        cur.close()
        db.close()

@app.route("/login", methods=["POST"])
def login():
    db, cur = get_cursor()
    data = request.get_json()
    
    email = data.get("email")
    password = data.get("password")
    
    if not email or not password:
        cur.close()
        db.close()
        return jsonify({"message": "Email and password required!"}), 400
    
    try:
        cur.execute("SELECT * FROM users WHERE email = %s", (email,))
        user = cur.fetchone()
        
        if not user:
            return jsonify({"message": "Invalid credentials!"}), 401
        
        stored_hash = user["password"]
        if isinstance(stored_hash, bytes):
            stored_hash = stored_hash.decode('utf-8')
        
        if not bcrypt.checkpw(password.encode('utf-8'), stored_hash.encode('utf-8')):
            return jsonify({"message": "Invalid credentials!"}), 401
        
        # Update last seen
        cur.execute("UPDATE users SET last_seen = NOW() WHERE id = %s", (user['id'],))
        db.commit()
        
        return jsonify({
            "message": f"Welcome back, {user['name']}! 🎉",
            "user_id": user['id'],
            "name": user['name'],
            "email": user['email'],
            "phone": user['phone'],
            "location": user['location']
        }), 200
    except Exception as e:
        return jsonify({"message": f"Login error: {str(e)}"}), 500
    finally:
        cur.close()
        db.close()

# ============== BOOK ROUTES ==============
@app.route('/books', methods=['GET'])
def get_books():
    db, cur = get_cursor()
    try:
        cur.execute("""
            SELECT 
                b.id, b.title, b.author, b.cover_url, b.genre, b.description,
                b.rent_amount, b.rent_duration_days, b.location, b.is_available,
                b.owner_id, u.name AS owner_name, u.phone AS owner_phone, u.email AS owner_email
            FROM books b
            LEFT JOIN users u ON b.owner_id = u.id
            WHERE b.is_available = TRUE
            ORDER BY b.id DESC
        """)
        books = cur.fetchall()
        return jsonify(books), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 500
    finally:
        cur.close()
        db.close()

@app.route('/add_book', methods=['POST'])
def add_book():
    db, cur = get_cursor()
    data = request.get_json()
    
    title = data.get('title')
    author = data.get('author')
    cover_url = data.get('cover_url', '')
    genre = data.get('genre', '')
    description = data.get('description', '')
    rent_amount = data.get('rent_amount', 0)
    rent_duration = data.get('rent_duration_days', 7)
    location = data.get('location', '')
    owner_id = data.get('owner_id')
    
    if not title or not author or not owner_id:
        return jsonify({'message': 'Title, author and owner required'}), 400
    
    try:
        cur.execute(
            """INSERT INTO books (title, author, cover_url, genre, description, 
               rent_amount, rent_duration_days, location, owner_id) 
               VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s)""",
            (title, author, cover_url, genre, description, rent_amount, rent_duration, location, owner_id)
        )
        db.commit()
        return jsonify({'message': 'Book added successfully! 📚'}), 200
    except Exception as e:
        db.rollback()
        return jsonify({'message': f'Error: {str(e)}'}), 500
    finally:
        cur.close()
        db.close()

# ============== RENTAL ROUTES ==============
@app.route('/rent', methods=['POST'])
def rent_book():
    db, cur = get_cursor()
    data = request.get_json()
    
    user_id = data.get('user_id')
    book_id = data.get('book_id')
    payment_method = data.get('payment_method', 'cash')
    
    if not user_id or not book_id:
        return jsonify({'message': 'User and book required'}), 400
    
    try:
        # Check if book is available
        cur.execute("SELECT * FROM books WHERE id = %s AND is_available = TRUE", (book_id,))
        book = cur.fetchone()
        
        if not book:
            return jsonify({'message': 'Book not available'}), 400
        
        # Check if already rented
        cur.execute("""
            SELECT * FROM rentals 
            WHERE user_id = %s AND book_id = %s AND status = 'active'
        """, (user_id, book_id))
        
        if cur.fetchone():
            return jsonify({'message': 'You already rented this book!'}), 400
        
        # Create rental
        rented_on = date.today()
        due_date = rented_on + timedelta(days=book['rent_duration_days'])
        
        cur.execute("""
            INSERT INTO rentals (user_id, book_id, rented_on, due_date, rent_amount, 
                               payment_method, payment_status, status)
            VALUES (%s, %s, %s, %s, %s, %s, %s, %s)
        """, (user_id, book_id, rented_on, due_date, book['rent_amount'], 
              payment_method, 'pending', 'active'))
        
        rental_id = cur.lastrowid
        
        # Mark book as unavailable
        cur.execute("UPDATE books SET is_available = FALSE WHERE id = %s", (book_id,))
        
        db.commit()
        
        return jsonify({
            'message': 'Rental initiated! 🎉',
            'rental_id': rental_id,
            'amount': float(book['rent_amount']),
            'due_date': due_date.strftime('%Y-%m-%d')
        }), 200
    except Exception as e:
        db.rollback()
        return jsonify({'message': f'Error: {str(e)}'}), 500
    finally:
        cur.close()
        db.close()

@app.route('/rentals/<int:user_id>', methods=['GET'])
def get_rentals(user_id):
    db, cur = get_cursor()
    try:
        cur.execute("""
            SELECT r.id, r.status, r.payment_status, r.rent_amount, r.rented_on, 
                   r.due_date, r.returned_on,
                   b.title, b.author, b.cover_url, b.owner_id,
                   u.name AS owner_name, u.phone AS owner_phone
            FROM rentals r
            JOIN books b ON r.book_id = b.id
            JOIN users u ON b.owner_id = u.id
            WHERE r.user_id = %s
            ORDER BY r.id DESC
        """, (user_id,))
        rentals = cur.fetchall()
        return jsonify(rentals), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 500
    finally:
        cur.close()
        db.close()

@app.route('/return/<int:rental_id>', methods=['POST'])
def return_book(rental_id):
    db, cur = get_cursor()
    try:
        # Get rental details
        cur.execute("SELECT * FROM rentals WHERE id = %s", (rental_id,))
        rental = cur.fetchone()
        
        if not rental:
            return jsonify({'message': 'Rental not found'}), 404
        
        # Update rental
        cur.execute("""
            UPDATE rentals 
            SET returned_on = %s, status = 'returned' 
            WHERE id = %s
        """, (date.today(), rental_id))
        
        # Mark book as available
        cur.execute("UPDATE books SET is_available = TRUE WHERE id = %s", (rental['book_id'],))
        
        db.commit()
        return jsonify({'message': 'Book returned successfully!'}), 200
    except Exception as e:
        db.rollback()
        return jsonify({'message': f'Error: {str(e)}'}), 500
    finally:
        cur.close()
        db.close()

# ============== PAYMENT ROUTES ==============
@app.route('/process_payment', methods=['POST'])
def process_payment():
    db, cur = get_cursor()
    data = request.get_json()
    
    rental_id = data.get('rental_id')
    payment_method = data.get('payment_method')
    
    if not rental_id:
        return jsonify({'message': 'Rental ID required'}), 400
    
    try:
        # Generate transaction ID
        transaction_id = f"TXN{secrets.token_hex(8).upper()}"
        
        # Get rental details
        cur.execute("SELECT * FROM rentals WHERE id = %s", (rental_id,))
        rental = cur.fetchone()
        
        if not rental:
            return jsonify({'message': 'Rental not found'}), 404
        
        # Create payment record
        cur.execute("""
            INSERT INTO payments (rental_id, user_id, amount, payment_method, 
                                transaction_id, payment_status)
            VALUES (%s, %s, %s, %s, %s, %s)
        """, (rental_id, rental['user_id'], rental['rent_amount'], 
              payment_method, transaction_id, 'completed'))
        
        # Update rental payment status
        cur.execute("""
            UPDATE rentals 
            SET payment_status = 'completed', transaction_id = %s 
            WHERE id = %s
        """, (transaction_id, rental_id))
        
        db.commit()
        
        return jsonify({
            'message': 'Payment successful! 💳',
            'transaction_id': transaction_id,
            'amount': float(rental['rent_amount'])
        }), 200
    except Exception as e:
        db.rollback()
        return jsonify({'message': f'Error: {str(e)}'}), 500
    finally:
        cur.close()
        db.close()

# ============== MESSAGING ROUTES ==============
@app.route('/messages/<int:user_id>', methods=['GET'])
def get_messages(user_id):
    db, cur = get_cursor()
    try:
        cur.execute("""
            SELECT m.*, 
                   sender.name AS sender_name,
                   receiver.name AS receiver_name,
                   b.title AS book_title
            FROM messages m
            JOIN users sender ON m.sender_id = sender.id
            JOIN users receiver ON m.receiver_id = receiver.id
            LEFT JOIN books b ON m.book_id = b.id
            WHERE m.sender_id = %s OR m.receiver_id = %s
            ORDER BY m.sent_at DESC
        """, (user_id, user_id))
        messages = cur.fetchall()
        return jsonify(messages), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 500
    finally:
        cur.close()
        db.close()

@app.route('/send_message', methods=['POST'])
def send_message():
    db, cur = get_cursor()
    data = request.get_json()
    
    sender_id = data.get('sender_id')
    receiver_id = data.get('receiver_id')
    message = data.get('message')
    book_id = data.get('book_id')
    
    if not sender_id or not receiver_id or not message:
        return jsonify({'message': 'Required fields missing'}), 400
    
    try:
        cur.execute("""
            INSERT INTO messages (sender_id, receiver_id, book_id, message)
            VALUES (%s, %s, %s, %s)
        """, (sender_id, receiver_id, book_id, message))
        db.commit()
        
        message_id = cur.lastrowid
        
        # Emit via socket
        socketio.emit('new_message', {
            'id': message_id,
            'sender_id': sender_id,
            'receiver_id': receiver_id,
            'message': message,
            'sent_at': datetime.now().isoformat()
        }, room=f'user_{receiver_id}')
        
        return jsonify({'message': 'Message sent!', 'id': message_id}), 200
    except Exception as e:
        db.rollback()
        return jsonify({'message': f'Error: {str(e)}'}), 500
    finally:
        cur.close()
        db.close()

@app.route('/conversations/<int:user_id>', methods=['GET'])
def get_conversations(user_id):
    db, cur = get_cursor()
    try:
        cur.execute("""
            SELECT DISTINCT
                CASE 
                    WHEN m.sender_id = %s THEN m.receiver_id
                    ELSE m.sender_id
                END AS other_user_id,
                u.name AS other_user_name,
                MAX(m.sent_at) AS last_message_time
            FROM messages m
            JOIN users u ON (
                CASE 
                    WHEN m.sender_id = %s THEN m.receiver_id = u.id
                    ELSE m.sender_id = u.id
                END
            )
            WHERE m.sender_id = %s OR m.receiver_id = %s
            GROUP BY other_user_id, other_user_name
            ORDER BY last_message_time DESC
        """, (user_id, user_id, user_id, user_id))
        conversations = cur.fetchall()
        return jsonify(conversations), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 500
    finally:
        cur.close()
        db.close()

# ============== SOCKET.IO EVENTS ==============
@socketio.on('join')
def on_join(data):
    user_id = data.get('user_id')
    room = f'user_{user_id}'
    join_room(room)
    emit('joined', {'room': room})

@socketio.on('leave')
def on_leave(data):
    user_id = data.get('user_id')
    room = f'user_{user_id}'
    leave_room(room)

# ============== STATS ==============
@app.route('/stats', methods=['GET'])
def get_stats():
    db, cur = get_cursor()
    try:
        cur.execute("SELECT COUNT(*) as count FROM books WHERE is_available = TRUE")
        books = cur.fetchone()['count']
        
        cur.execute("SELECT COUNT(*) as count FROM users")
        users = cur.fetchone()['count']
        
        cur.execute("SELECT COUNT(*) as count FROM rentals WHERE status = 'active'")
        rentals = cur.fetchone()['count']
        
        return jsonify({'books': books, 'users': users, 'rentals': rentals}), 200
    finally:
        cur.close()
        db.close()

# ============== ADMIN ROUTES ==============
def check_admin(user_id):
    """Check if user is admin"""
    db, cur = get_cursor()
    try:
        cur.execute("SELECT role FROM users WHERE id = %s", (user_id,))
        user = cur.fetchone()
        return user and user['role'] == 'admin'
    finally:
        cur.close()
        db.close()

def log_admin_action(admin_id, action, target_type, target_id, description):
    """Log admin actions"""
    db, cur = get_cursor()
    try:
        cur.execute("""
            INSERT INTO admin_logs (admin_id, action, target_type, target_id, description)
            VALUES (%s, %s, %s, %s, %s)
        """, (admin_id, action, target_type, target_id, description))
        db.commit()
    finally:
        cur.close()
        db.close()

@app.route('/admin/login', methods=['POST'])
def admin_login():
    db, cur = get_cursor()
    data = request.get_json()
    
    email = data.get("email")
    password = data.get("password")
    
    if not email or not password:
        return jsonify({"message": "Email and password required!"}), 400
    
    try:
        cur.execute("SELECT * FROM users WHERE email = %s AND role = 'admin'", (email,))
        admin = cur.fetchone()
        
        if not admin:
            return jsonify({"message": "Invalid admin credentials!"}), 401
        
        stored_hash = admin["password"]
        if isinstance(stored_hash, bytes):
            stored_hash = stored_hash.decode('utf-8')
        
        if not bcrypt.checkpw(password.encode('utf-8'), stored_hash.encode('utf-8')):
            return jsonify({"message": "Invalid admin credentials!"}), 401
        
        log_admin_action(admin['id'], 'login', 'user', admin['id'], 'Admin logged in')
        
        return jsonify({
            "message": f"Welcome Admin {admin['name']}!",
            "admin_id": admin['id'],
            "name": admin['name'],
            "email": admin['email']
        }), 200
    finally:
        cur.close()
        db.close()

@app.route('/admin/dashboard', methods=['GET'])
def admin_dashboard():
    admin_id = request.args.get('admin_id')
    
    if not admin_id or not check_admin(admin_id):
        return jsonify({"message": "Unauthorized"}), 403
    
    db, cur = get_cursor()
    try:
        cur.execute("SELECT * FROM admin_dashboard_stats")
        stats = cur.fetchone()
        return jsonify(stats), 200
    finally:
        cur.close()
        db.close()

@app.route('/admin/users', methods=['GET'])
def admin_get_users():
    admin_id = request.args.get('admin_id')
    
    if not admin_id or not check_admin(admin_id):
        return jsonify({"message": "Unauthorized"}), 403
    
    db, cur = get_cursor()
    try:
        cur.execute("""
            SELECT id, name, email, phone, location, role, is_active, is_blocked, 
                   created_at, last_seen
            FROM users
            WHERE role = 'user'
            ORDER BY created_at DESC
        """)
        users = cur.fetchall()
        return jsonify(users), 200
    finally:
        cur.close()
        db.close()

@app.route('/admin/user/<int:user_id>/block', methods=['POST'])
def admin_block_user(user_id):
    data = request.get_json()
    admin_id = data.get('admin_id')
    
    if not admin_id or not check_admin(admin_id):
        return jsonify({"message": "Unauthorized"}), 403
    
    db, cur = get_cursor()
    try:
        cur.execute("UPDATE users SET is_blocked = TRUE WHERE id = %s", (user_id,))
        db.commit()
        
        log_admin_action(admin_id, 'block_user', 'user', user_id, f'Blocked user ID {user_id}')
        
        return jsonify({"message": "User blocked successfully"}), 200
    finally:
        cur.close()
        db.close()

@app.route('/admin/user/<int:user_id>/unblock', methods=['POST'])
def admin_unblock_user(user_id):
    data = request.get_json()
    admin_id = data.get('admin_id')
    
    if not admin_id or not check_admin(admin_id):
        return jsonify({"message": "Unauthorized"}), 403
    
    db, cur = get_cursor()
    try:
        cur.execute("UPDATE users SET is_blocked = FALSE WHERE id = %s", (user_id,))
        db.commit()
        
        log_admin_action(admin_id, 'unblock_user', 'user', user_id, f'Unblocked user ID {user_id}')
        
        return jsonify({"message": "User unblocked successfully"}), 200
    finally:
        cur.close()
        db.close()

@app.route('/admin/user/<int:user_id>/delete', methods=['DELETE'])
def admin_delete_user(user_id):
    admin_id = request.args.get('admin_id')
    
    if not admin_id or not check_admin(admin_id):
        return jsonify({"message": "Unauthorized"}), 403
    
    db, cur = get_cursor()
    try:
        cur.execute("DELETE FROM users WHERE id = %s", (user_id,))
        db.commit()
        
        log_admin_action(admin_id, 'delete_user', 'user', user_id, f'Deleted user ID {user_id}')
        
        return jsonify({"message": "User deleted successfully"}), 200
    finally:
        cur.close()
        db.close()

@app.route('/admin/books', methods=['GET'])
def admin_get_books():
    admin_id = request.args.get('admin_id')
    
    if not admin_id or not check_admin(admin_id):
        return jsonify({"message": "Unauthorized"}), 403
    
    db, cur = get_cursor()
    try:
        cur.execute("""
            SELECT b.*, u.name as owner_name, u.email as owner_email
            FROM books b
            JOIN users u ON b.owner_id = u.id
            ORDER BY b.created_at DESC
        """)
        books = cur.fetchall()
        return jsonify(books), 200
    finally:
        cur.close()
        db.close()

@app.route('/admin/book/<int:book_id>/delete', methods=['DELETE'])
def admin_delete_book(book_id):
    admin_id = request.args.get('admin_id')
    
    if not admin_id or not check_admin(admin_id):
        return jsonify({"message": "Unauthorized"}), 403
    
    db, cur = get_cursor()
    try:
        cur.execute("DELETE FROM books WHERE id = %s", (book_id,))
        db.commit()
        
        log_admin_action(admin_id, 'delete_book', 'book', book_id, f'Deleted book ID {book_id}')
        
        return jsonify({"message": "Book deleted successfully"}), 200
    finally:
        cur.close()
        db.close()

@app.route('/admin/rentals', methods=['GET'])
def admin_get_rentals():
    admin_id = request.args.get('admin_id')
    
    if not admin_id or not check_admin(admin_id):
        return jsonify({"message": "Unauthorized"}), 403
    
    db, cur = get_cursor()
    try:
        cur.execute("""
            SELECT r.*, 
                   u.name as renter_name, u.email as renter_email,
                   b.title as book_title, b.author as book_author,
                   o.name as owner_name
            FROM rentals r
            JOIN users u ON r.user_id = u.id
            JOIN books b ON r.book_id = b.id
            JOIN users o ON b.owner_id = o.id
            ORDER BY r.created_at DESC
        """)
        rentals = cur.fetchall()
        return jsonify(rentals), 200
    finally:
        cur.close()
        db.close()

@app.route('/admin/payments', methods=['GET'])
def admin_get_payments():
    admin_id = request.args.get('admin_id')
    
    if not admin_id or not check_admin(admin_id):
        return jsonify({"message": "Unauthorized"}), 403
    
    db, cur = get_cursor()
    try:
        cur.execute("""
            SELECT p.*, u.name as user_name, u.email as user_email,
                   r.rent_amount, b.title as book_title
            FROM payments p
            JOIN users u ON p.user_id = u.id
            JOIN rentals r ON p.rental_id = r.id
            JOIN books b ON r.book_id = b.id
            ORDER BY p.payment_date DESC
        """)
        payments = cur.fetchall()
        return jsonify(payments), 200
    finally:
        cur.close()
        db.close()

@app.route('/admin/reports', methods=['GET'])
def admin_get_reports():
    admin_id = request.args.get('admin_id')
    
    if not admin_id or not check_admin(admin_id):
        return jsonify({"message": "Unauthorized"}), 403
    
    db, cur = get_cursor()
    try:
        cur.execute("""
            SELECT r.*, u.name as reporter_name
            FROM reports r
            JOIN users u ON r.reporter_id = u.id
            ORDER BY r.created_at DESC
        """)
        reports = cur.fetchall()
        return jsonify(reports), 200
    finally:
        cur.close()
        db.close()

@app.route('/admin/analytics', methods=['GET'])
def admin_analytics():
    admin_id = request.args.get('admin_id')
    
    if not admin_id or not check_admin(admin_id):
        return jsonify({"message": "Unauthorized"}), 403
    
    db, cur = get_cursor()
    try:
        # Monthly revenue
        cur.execute("SELECT * FROM monthly_revenue")
        monthly = cur.fetchall()
        
        # Genre stats
        cur.execute("SELECT * FROM genre_stats")
        genres = cur.fetchall()
        
        # Popular books
        cur.execute("SELECT * FROM popular_books")
        popular = cur.fetchall()
        
        # Top users
        cur.execute("SELECT * FROM top_users")
        top_users = cur.fetchall()
        
        return jsonify({
            'monthly_revenue': monthly,
            'genre_stats': genres,
            'popular_books': popular,
            'top_users': top_users
        }), 200
    finally:
        cur.close()
        db.close()

@app.route('/admin/logs', methods=['GET'])
def admin_get_logs():
    admin_id = request.args.get('admin_id')
    
    if not admin_id or not check_admin(admin_id):
        return jsonify({"message": "Unauthorized"}), 403
    
    db, cur = get_cursor()
    try:
        cur.execute("""
            SELECT l.*, u.name as admin_name
            FROM admin_logs l
            JOIN users u ON l.admin_id = u.id
            ORDER BY l.created_at DESC
            LIMIT 100
        """)
        logs = cur.fetchall()
        return jsonify(logs), 200
    finally:
        cur.close()
        db.close()

@app.route('/admin/settings', methods=['GET'])
def admin_get_settings():
    admin_id = request.args.get('admin_id')
    
    if not admin_id or not check_admin(admin_id):
        return jsonify({"message": "Unauthorized"}), 403
    
    db, cur = get_cursor()
    try:
        cur.execute("SELECT * FROM site_settings")
        settings = cur.fetchall()
        return jsonify(settings), 200
    finally:
        cur.close()
        db.close()

@app.route('/admin/settings', methods=['POST'])
def admin_update_settings():
    data = request.get_json()
    admin_id = data.get('admin_id')
    
    if not admin_id or not check_admin(admin_id):
        return jsonify({"message": "Unauthorized"}), 403
    
    db, cur = get_cursor()
    try:
        for key, value in data.items():
            if key != 'admin_id':
                cur.execute("""
                    UPDATE site_settings 
                    SET setting_value = %s, updated_by = %s 
                    WHERE setting_key = %s
                """, (value, admin_id, key))
        
        db.commit()
        log_admin_action(admin_id, 'update_settings', 'user', admin_id, 'Updated site settings')
        
        return jsonify({"message": "Settings updated successfully"}), 200
    finally:
        cur.close()
        db.close()

# ============== RUN ==============
if __name__ == '__main__':
    print("\n" + "="*60)
    print("🚀 ENHANCED BOOK BAZAAR - Starting Server...")
    print("="*60)
    print("📍 Server: http://127.0.0.1:5000")
    print("💬 Chat: Enabled")
    print("💳 Payment: Integrated")
    print("📍 Location: Enabled")
    print("="*60 + "\n")
    
    socketio.run(app, debug=True, port=5000, allow_unsafe_werkzeug=True)