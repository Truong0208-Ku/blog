const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { URL } = require('url');

const PORT = process.env.PORT || 3000;
const publicDir = path.join(__dirname, 'public');
const dataDir = path.join(__dirname, 'data');
const dbPath = path.join(dataDir, 'db.json');

function ensureDir(dir) {
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
}

function hashPassword(password, salt = crypto.randomBytes(16).toString('hex')) {
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

function verifyPassword(password, stored) {
  if (!stored || !stored.includes(':')) return false;
  const [salt, originalHash] = stored.split(':');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return crypto.timingSafeEqual(Buffer.from(hash, 'hex'), Buffer.from(originalHash, 'hex'));
}

function slugify(text) {
  return String(text || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-');
}

function readDb() {
  return JSON.parse(fs.readFileSync(dbPath, 'utf8'));
}

function writeDb(db) {
  fs.writeFileSync(dbPath, JSON.stringify(db, null, 2), 'utf8');
}

function getNextId(items) {
  return items.length ? Math.max(...items.map((x) => x.id)) + 1 : 1;
}

function createSeedDb() {
  const now = new Date().toISOString();
  return {
    users: [
      {
        id: 1,
        name: 'Admin Nguyet',
        email: 'admin@blog.local',
        password_hash: hashPassword('admin123'),
        role: 'admin',
        created_at: now
      },
      {
        id: 2,
        name: 'Tac gia demo',
        email: 'author@blog.local',
        password_hash: hashPassword('author123'),
        role: 'author',
        created_at: now
      }
    ],
    sessions: [],
    posts: [
      {
        id: 1,
        title: 'Một ngày bình yên',
        excerpt: 'Giữ cho lòng mình một khoảng lặng giữa nhịp sống vội vàng.',
        content: 'Có những ngày mình chỉ muốn ngồi yên, pha một tách trà và nhìn nắng đổ lên bậc cửa. Hóa ra bình yên không phải là nơi không có tiếng ồn, mà là nơi lòng mình không còn chao đảo.',
        image: 'https://images.unsplash.com/photo-1507525428034-b723cf961d3e?auto=format&fit=crop&w=1200&q=80',
        category: 'Tản văn',
        slug: 'mot-ngay-binh-yen',
        status: 'published',
        author_id: 2,
        created_at: now,
        updated_at: now
      }
    ],
    comments: [
      {
        id: 1,
        post_id: 1,
        user_id: 2,
        author: 'Tac gia demo',
        content: 'Bình yên đôi khi chỉ là được thở chậm lại.',
        status: 'published',
        created_at: now
      }
    ],
    about: {
      id: 1,
      badge: 'Giới thiệu',
      title: 'Minh Nguyệt',
      highlight: 'Nguyệt',
      description_1: 'Chào mọi người, mình là Minh Nguyệt — người dùng con chữ để kể lại những khoảng lặng, những điều chưa kịp nói và cả những ngày bình thường nhưng vẫn đáng nhớ.',
      description_2: 'Mình có thói quen giữ lại mọi thứ bằng câu chữ: một buổi chiều nhiều nắng, một lời nói làm lòng chùng xuống, một niềm vui nhỏ đến bất ngờ. Blog này là nơi mình gom lại những điều ấy.',
      description_3: 'Nếu bạn cũng từng muốn đi chậm một chút giữa rất nhiều bộn bề, hy vọng bạn sẽ tìm thấy chút đồng cảm ở đây.',
      image: 'https://images.unsplash.com/photo-1529626455594-4ff0802cfb7e?auto=format&fit=crop&w=1000&q=80',
      button_text: 'Nói chuyện với Nguyệt',
      button_link: '#contact',
      updated_at: now
    }
  };
}

function ensureDb() {
  ensureDir(dataDir);
  if (!fs.existsSync(dbPath)) writeDb(createSeedDb());
  const db = readDb();
  db.users ||= [];
  db.sessions ||= [];
  db.posts ||= [];
  db.comments ||= [];
  db.about ||= createSeedDb().about;
  if (!db.users.some((u) => u.role === 'admin')) {
    db.users.push({
      id: getNextId(db.users),
      name: 'Admin Nguyet',
      email: 'admin@blog.local',
      password_hash: hashPassword('admin123'),
      role: 'admin',
      created_at: new Date().toISOString()
    });
  }
  writeDb(db);
}

ensureDb();

function sendJson(res, status, data, extraHeaders = {}) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    ...extraHeaders
  });
  res.end(JSON.stringify(data));
}

function sendText(res, status, text) {
  res.writeHead(status, { 'Content-Type': 'text/plain; charset=utf-8' });
  res.end(text);
}

function parseBody(req) {
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', (chunk) => {
      body += chunk;
      if (body.length > 1e6) req.socket.destroy();
    });
    req.on('end', () => {
      if (!body) return resolve({});
      try {
        resolve(JSON.parse(body));
      } catch (err) {
        reject(new Error('JSON không hợp lệ'));
      }
    });
  });
}

function parseCookies(req) {
  const cookieHeader = req.headers.cookie || '';
  return Object.fromEntries(
    cookieHeader.split(';').map((item) => item.trim()).filter(Boolean).map((item) => {
      const idx = item.indexOf('=');
      return [item.slice(0, idx), decodeURIComponent(item.slice(idx + 1))];
    })
  );
}

function buildUserProfile(user) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    created_at: user.created_at
  };
}

function getSessionUser(req) {
  const cookies = parseCookies(req);
  const token = cookies.session_token;
  if (!token) return null;
  const db = readDb();
  const session = db.sessions.find((s) => s.token === token && new Date(s.expires_at) > new Date());
  if (!session) return null;
  const user = db.users.find((u) => u.id === session.user_id);
  return user ? buildUserProfile(user) : null;
}

function requireAuth(req, res) {
  const user = getSessionUser(req);
  if (!user) {
    sendJson(res, 401, { error: 'Vui lòng đăng nhập' });
    return null;
  }
  return user;
}

function requireRole(req, res, roles) {
  const user = requireAuth(req, res);
  if (!user) return null;
  if (!roles.includes(user.role)) {
    sendJson(res, 403, { error: 'Bạn không có quyền truy cập' });
    return null;
  }
  return user;
}

function safeFilePath(p) {
  const resolved = path.join(publicDir, p === '/' ? '/index.html' : p);
  if (!resolved.startsWith(publicDir)) return null;
  return resolved;
}

function sendFile(res, filePath) {
  const ext = path.extname(filePath).toLowerCase();
  const types = {
    '.html': 'text/html; charset=utf-8',
    '.js': 'application/javascript; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.svg': 'image/svg+xml'
  };
  fs.readFile(filePath, (err, content) => {
    if (err) return sendText(res, 404, 'Not found');
    res.writeHead(200, { 'Content-Type': types[ext] || 'application/octet-stream' });
    res.end(content);
  });
}

function enrichPost(post, db) {
  const author = db.users.find((u) => u.id === post.author_id);
  return {
    ...post,
    author_name: author ? author.name : 'Không rõ',
    comment_count: db.comments.filter((c) => c.post_id === post.id && c.status === 'published').length
  };
}

function routeMatch(pathname, pattern) {
  const a = pathname.split('/').filter(Boolean);
  const b = pattern.split('/').filter(Boolean);
  if (a.length !== b.length) return null;
  const params = {};
  for (let i = 0; i < b.length; i += 1) {
    if (b[i].startsWith(':')) params[b[i].slice(1)] = a[i];
    else if (a[i] !== b[i]) return null;
  }
  return params;
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);
  const pathname = decodeURIComponent(url.pathname);

  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type'
    });
    return res.end();
  }

  try {
    if (pathname === '/api/auth/register' && req.method === 'POST') {
      const body = await parseBody(req);
      const name = String(body.name || '').trim();
      const email = String(body.email || '').trim().toLowerCase();
      const password = String(body.password || '');
      if (!name || !email || !password) return sendJson(res, 400, { error: 'Tên, email, mật khẩu là bắt buộc' });
      if (password.length < 6) return sendJson(res, 400, { error: 'Mật khẩu phải từ 6 ký tự' });
      const db = readDb();
      if (db.users.some((u) => u.email === email)) return sendJson(res, 409, { error: 'Email đã tồn tại' });
      const user = {
        id: getNextId(db.users),
        name,
        email,
        password_hash: hashPassword(password),
        role: 'author',
        created_at: new Date().toISOString()
      };
      db.users.push(user);
      writeDb(db);
      return sendJson(res, 201, { message: 'Đăng ký thành công', user: buildUserProfile(user) });
    }

    if (pathname === '/api/auth/login' && req.method === 'POST') {
      const body = await parseBody(req);
      const email = String(body.email || '').trim().toLowerCase();
      const password = String(body.password || '');
      const db = readDb();
      const user = db.users.find((u) => u.email === email);
      if (!user || !verifyPassword(password, user.password_hash)) {
        return sendJson(res, 401, { error: 'Email hoặc mật khẩu không đúng' });
      }
      const token = crypto.randomBytes(24).toString('hex');
      const expiresAt = new Date(Date.now() + 1000 * 60 * 60 * 24 * 7).toISOString();
      db.sessions = db.sessions.filter((s) => s.user_id !== user.id);
      db.sessions.push({ token, user_id: user.id, expires_at: expiresAt, created_at: new Date().toISOString() });
      writeDb(db);
      return sendJson(res, 200, { message: 'Đăng nhập thành công', user: buildUserProfile(user) }, {
        'Set-Cookie': `session_token=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=604800`
      });
    }

    if (pathname === '/api/auth/logout' && req.method === 'POST') {
      const cookies = parseCookies(req);
      const db = readDb();
      db.sessions = db.sessions.filter((s) => s.token !== cookies.session_token);
      writeDb(db);
      return sendJson(res, 200, { message: 'Đã đăng xuất' }, {
        'Set-Cookie': 'session_token=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0'
      });
    }

    if (pathname === '/api/auth/me' && req.method === 'GET') {
      const user = getSessionUser(req);
      return sendJson(res, 200, { user });
    }

    if (pathname === '/api/about' && req.method === 'GET') {
      return sendJson(res, 200, readDb().about);
    }

    if (pathname === '/api/about' && req.method === 'PUT') {
      const user = requireRole(req, res, ['admin']);
      if (!user) return;
      const body = await parseBody(req);
      const db = readDb();
      db.about = {
        ...db.about,
        badge: String(body.badge || '').trim() || 'Giới thiệu',
        title: String(body.title || '').trim(),
        highlight: String(body.highlight || '').trim(),
        description_1: String(body.description_1 || '').trim(),
        description_2: String(body.description_2 || '').trim(),
        description_3: String(body.description_3 || '').trim(),
        image: String(body.image || '').trim(),
        button_text: String(body.button_text || '').trim() || 'Nói chuyện với Nguyệt',
        button_link: String(body.button_link || '').trim() || '#contact',
        updated_at: new Date().toISOString(),
        updated_by: user.id
      };
      writeDb(db);
      return sendJson(res, 200, db.about);
    }

    if (pathname === '/api/about' && req.method === 'DELETE') {
      const user = requireRole(req, res, ['admin']);
      if (!user) return;
      const db = readDb();
      db.about = { ...db.about, title: '', highlight: '', description_1: '', description_2: '', description_3: '', image: '', button_text: '', button_link: '#contact', updated_at: new Date().toISOString(), updated_by: user.id };
      writeDb(db);
      return sendJson(res, 200, { message: 'Đã xoá nội dung giới thiệu' });
    }

    if (pathname === '/api/posts' && req.method === 'GET') {
      const db = readDb();
      const items = db.posts.filter((p) => p.status === 'published').sort((a, b) => new Date(b.created_at) - new Date(a.created_at)).map((p) => enrichPost(p, db));
      return sendJson(res, 200, items);
    }

    let params = routeMatch(pathname, '/api/posts/:id');
    if (params && req.method === 'GET') {
      const db = readDb();
      const user = getSessionUser(req);
      const post = db.posts.find((p) => p.id === Number(params.id));
      if (!post) return sendJson(res, 404, { error: 'Không tìm thấy bài viết' });
      const allowed = post.status === 'published' || (user && (user.role === 'admin' || user.id === post.author_id));
      if (!allowed) return sendJson(res, 403, { error: 'Bạn không có quyền xem bài viết này' });
      return sendJson(res, 200, enrichPost(post, db));
    }

    if (pathname === '/api/posts' && req.method === 'POST') {
      const user = requireRole(req, res, ['author', 'admin']);
      if (!user) return;
      const body = await parseBody(req);
      const title = String(body.title || '').trim();
      const content = String(body.content || '').trim();
      if (!title || !content) return sendJson(res, 400, { error: 'Tiêu đề và nội dung là bắt buộc' });
      const db = readDb();
      const baseSlug = slugify(title) || `post-${Date.now()}`;
      let slug = baseSlug;
      let i = 1;
      while (db.posts.some((p) => p.slug === slug)) slug = `${baseSlug}-${i++}`;
      const now = new Date().toISOString();
      const post = {
        id: getNextId(db.posts),
        title,
        excerpt: String(body.excerpt || '').trim(),
        content,
        image: String(body.image || '').trim(),
        category: String(body.category || '').trim() || 'Chung',
        slug,
        status: body.status === 'draft' ? 'draft' : 'published',
        author_id: user.id,
        created_at: now,
        updated_at: now
      };
      db.posts.push(post);
      writeDb(db);
      return sendJson(res, 201, enrichPost(post, db));
    }

    if (pathname === '/api/my/posts' && req.method === 'GET') {
      const user = requireRole(req, res, ['author', 'admin']);
      if (!user) return;
      const db = readDb();
      const items = db.posts.filter((p) => (user.role === 'admin' ? true : p.author_id === user.id)).sort((a, b) => new Date(b.updated_at) - new Date(a.updated_at)).map((p) => enrichPost(p, db));
      return sendJson(res, 200, items);
    }

    params = routeMatch(pathname, '/api/posts/:id');
    if (params && req.method === 'PUT') {
      const user = requireRole(req, res, ['author', 'admin']);
      if (!user) return;
      const body = await parseBody(req);
      const db = readDb();
      const idx = db.posts.findIndex((p) => p.id === Number(params.id));
      if (idx === -1) return sendJson(res, 404, { error: 'Không tìm thấy bài viết' });
      const current = db.posts[idx];
      if (user.role !== 'admin' && current.author_id !== user.id) {
        return sendJson(res, 403, { error: 'Bạn chỉ được sửa bài của chính mình' });
      }
      const title = String(body.title || '').trim();
      const content = String(body.content || '').trim();
      if (!title || !content) return sendJson(res, 400, { error: 'Tiêu đề và nội dung là bắt buộc' });
      let slug = current.slug;
      if (title !== current.title) {
        const baseSlug = slugify(title) || current.slug;
        slug = baseSlug;
        let i = 1;
        while (db.posts.some((p) => p.slug === slug && p.id !== current.id)) slug = `${baseSlug}-${i++}`;
      }
      db.posts[idx] = {
        ...current,
        title,
        excerpt: String(body.excerpt || '').trim(),
        content,
        image: String(body.image || '').trim(),
        category: String(body.category || '').trim() || 'Chung',
        status: body.status === 'draft' ? 'draft' : 'published',
        slug,
        updated_at: new Date().toISOString()
      };
      writeDb(db);
      return sendJson(res, 200, enrichPost(db.posts[idx], db));
    }

    params = routeMatch(pathname, '/api/posts/:id');
    if (params && req.method === 'DELETE') {
      const user = requireRole(req, res, ['author', 'admin']);
      if (!user) return;
      const db = readDb();
      const post = db.posts.find((p) => p.id === Number(params.id));
      if (!post) return sendJson(res, 404, { error: 'Không tìm thấy bài viết' });
      if (user.role !== 'admin' && post.author_id !== user.id) {
        return sendJson(res, 403, { error: 'Bạn chỉ được xoá bài của chính mình' });
      }
      db.posts = db.posts.filter((p) => p.id !== Number(params.id));
      db.comments = db.comments.filter((c) => c.post_id !== Number(params.id));
      writeDb(db);
      return sendJson(res, 200, { message: 'Đã xoá bài viết' });
    }

    params = routeMatch(pathname, '/api/posts/:id/comments');
    if (params && req.method === 'GET') {
      const db = readDb();
      const comments = db.comments.filter((c) => c.post_id === Number(params.id) && c.status === 'published').sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
      return sendJson(res, 200, comments);
    }

    params = routeMatch(pathname, '/api/posts/:id/comments');
    if (params && req.method === 'POST') {
      const user = requireAuth(req, res);
      if (!user) return;
      const body = await parseBody(req);
      const content = String(body.content || '').trim();
      if (!content) return sendJson(res, 400, { error: 'Nội dung bình luận là bắt buộc' });
      const db = readDb();
      const post = db.posts.find((p) => p.id === Number(params.id) && p.status === 'published');
      if (!post) return sendJson(res, 404, { error: 'Không tìm thấy bài viết' });
      const comment = { id: getNextId(db.comments), post_id: post.id, user_id: user.id, author: user.name, content, status: 'published', created_at: new Date().toISOString() };
      db.comments.push(comment);
      writeDb(db);
      return sendJson(res, 201, comment);
    }

    if (pathname === '/api/admin/posts' && req.method === 'GET') {
      const user = requireRole(req, res, ['admin']);
      if (!user) return;
      const db = readDb();
      return sendJson(res, 200, db.posts.sort((a, b) => new Date(b.updated_at) - new Date(a.updated_at)).map((p) => enrichPost(p, db)));
    }

    if (pathname === '/api/admin/comments' && req.method === 'GET') {
      const user = requireRole(req, res, ['admin']);
      if (!user) return;
      const db = readDb();
      const rows = db.comments.map((c) => ({ ...c, post_title: (db.posts.find((p) => p.id === c.post_id) || {}).title || 'Đã xoá' })).sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
      return sendJson(res, 200, rows);
    }

    if (pathname === '/api/admin/users' && req.method === 'GET') {
      const user = requireRole(req, res, ['admin']);
      if (!user) return;
      const db = readDb();
      return sendJson(res, 200, db.users.map(buildUserProfile));
    }

    params = routeMatch(pathname, '/api/admin/users/:id/role');
    if (params && req.method === 'PUT') {
      const user = requireRole(req, res, ['admin']);
      if (!user) return;
      const body = await parseBody(req);
      if (!['admin', 'author'].includes(body.role)) return sendJson(res, 400, { error: 'Role không hợp lệ' });
      const db = readDb();
      const target = db.users.find((u) => u.id === Number(params.id));
      if (!target) return sendJson(res, 404, { error: 'Không tìm thấy user' });
      target.role = body.role;
      writeDb(db);
      return sendJson(res, 200, buildUserProfile(target));
    }

    params = routeMatch(pathname, '/api/comments/:id');
    if (params && req.method === 'DELETE') {
      const user = requireRole(req, res, ['admin']);
      if (!user) return;
      const db = readDb();
      const exists = db.comments.some((c) => c.id === Number(params.id));
      if (!exists) return sendJson(res, 404, { error: 'Không tìm thấy bình luận' });
      db.comments = db.comments.filter((c) => c.id !== Number(params.id));
      writeDb(db);
      return sendJson(res, 200, { message: 'Đã xoá bình luận' });
    }

    const filePath = safeFilePath(pathname);
    if (filePath && fs.existsSync(filePath) && fs.statSync(filePath).isFile()) return sendFile(res, filePath);
    return sendFile(res, path.join(publicDir, 'index.html'));
  } catch (err) {
    return sendJson(res, 500, { error: err.message || 'Lỗi server' });
  }
});

server.listen(PORT, () => {
  console.log(`Server đang chạy tại http://localhost:${PORT}`);
});
