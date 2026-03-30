const API = '/api';
const fallbackImage = 'https://images.unsplash.com/photo-1492724441997-5dc865305da7?auto=format&fit=crop&w=1200&q=80';
const fallbackAboutImage = 'https://images.unsplash.com/photo-1529626455594-4ff0802cfb7e?auto=format&fit=crop&w=1000&q=80';

function qs(id) { return document.getElementById(id); }
function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}
function formatDate(dateString) { return dateString ? new Date(dateString).toLocaleString('vi-VN') : ''; }
function setMessage(id, text, ok = false) {
  const el = qs(id); if (!el) return;
  el.textContent = text || '';
  el.className = `mt-4 text-sm ${ok ? 'text-emerald-600' : 'text-rose-600'}`;
}
async function api(path, options = {}) {
  const res = await fetch(`${API}${path}`, {
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    ...options
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Có lỗi xảy ra');
  return data;
}
async function getMe() {
  const data = await api('/auth/me');
  return data.user;
}
function headerButtons(user) {
  if (!user) {
    return `
      <a href="/login.html" class="rounded-full border border-pink-200 px-4 py-2 text-sm font-medium text-pink-600">Đăng nhập</a>
      <a href="/register.html" class="rounded-full bg-pink-500 px-4 py-2 text-sm font-medium text-white">Đăng ký</a>
    `;
  }
  return `
    <a href="/dashboard.html" class="rounded-full border px-4 py-2 text-sm font-medium">Dashboard</a>
    ${user.role === 'admin' ? '<a href="/admin.html" class="rounded-full border px-4 py-2 text-sm font-medium">Admin</a>' : ''}
    <button onclick="logout()" class="rounded-full bg-slate-900 px-4 py-2 text-sm font-medium text-white">Đăng xuất</button>
  `;
}
async function setupHeader() {
  const container = qs('headerActions');
  if (!container) return;
  const user = await getMe().catch(() => null);
  container.innerHTML = headerButtons(user);
}
async function logout() {
  await api('/auth/logout', { method: 'POST' });
  window.location.href = '/';
}
function splitTitle(title, highlight) {
  const full = String(title || '');
  const part = String(highlight || '');
  if (!part) return { before: full, highlight: '', after: '' };
  const idx = full.toLowerCase().indexOf(part.toLowerCase());
  if (idx === -1) return { before: full, highlight: '', after: '' };
  return { before: full.slice(0, idx), highlight: full.slice(idx, idx + part.length), after: full.slice(idx + part.length) };
}

async function loadAboutSection() {
  const wrap = qs('aboutSection'); if (!wrap) return;
  const about = await api('/about');
  const { before, highlight, after } = splitTitle(about.title, about.highlight);
  const paragraphs = [about.description_1, about.description_2, about.description_3]
    .filter(Boolean)
    .map((t) => `<p class="mb-6 text-lg leading-9 text-slate-600">${escapeHtml(t)}</p>`)
    .join('');
  wrap.innerHTML = `
    <div>
      <img src="${escapeHtml(about.image || fallbackAboutImage)}" class="w-full rounded-[2rem] object-cover shadow-xl" alt="about" />
    </div>
    <div>
      <p class="mb-4 text-sm font-semibold uppercase tracking-[0.25em] text-pink-500">${escapeHtml(about.badge || 'Giới thiệu')}</p>
      <h2 class="mb-8 text-5xl font-bold">${escapeHtml(before)}${highlight ? `<span class="text-pink-500">${escapeHtml(highlight)}</span>` : ''}${escapeHtml(after)}</h2>
      ${paragraphs}
      <a href="${escapeHtml(about.button_link || '#contact')}" class="inline-flex rounded-full bg-gradient-to-r from-pink-500 to-orange-400 px-8 py-4 text-xl font-semibold text-white shadow-lg">${escapeHtml(about.button_text || 'Liên hệ')}</a>
    </div>
  `;
}

async function loadPublicPosts() {
  const el = qs('postsGrid'); if (!el) return;
  const posts = await api('/posts');
  el.innerHTML = posts.length ? posts.map((post) => `
    <article class="overflow-hidden rounded-[2rem] bg-white shadow-md transition hover:-translate-y-1 hover:shadow-xl">
      <img src="${escapeHtml(post.image || fallbackImage)}" class="h-56 w-full object-cover" alt="${escapeHtml(post.title)}" />
      <div class="p-5">
        <div class="mb-3 flex items-center justify-between text-sm">
          <span class="rounded-full bg-pink-50 px-3 py-1 font-medium text-pink-600">${escapeHtml(post.category || 'Chung')}</span>
          <span class="text-slate-400">${post.comment_count || 0} bình luận</span>
        </div>
        <h3 class="mb-3 text-xl font-semibold">${escapeHtml(post.title)}</h3>
        <p class="mb-4 line-clamp-3 leading-7 text-slate-600">${escapeHtml(post.excerpt || '')}</p>
        <div class="flex items-center justify-between text-sm">
          <span class="text-slate-400">${escapeHtml(post.author_name || '')}</span>
          <a href="/post.html?id=${post.id}" class="font-medium text-pink-500">Đọc tiếp →</a>
        </div>
      </div>
    </article>
  `).join('') : '<div class="rounded-[2rem] bg-white p-8 text-center shadow">Chưa có bài viết.</div>';
}

async function loadPostPage() {
  const params = new URLSearchParams(window.location.search);
  const id = params.get('id');
  const post = await api(`/posts/${id}`);
  qs('postDetail').innerHTML = `
    <img src="${escapeHtml(post.image || fallbackImage)}" class="mb-6 h-80 w-full rounded-[2rem] object-cover" alt="${escapeHtml(post.title)}" />
    <div class="mb-3 flex items-center gap-3 text-sm text-slate-500">
      <span class="rounded-full bg-pink-50 px-3 py-1 text-pink-600">${escapeHtml(post.category || 'Chung')}</span>
      <span>${escapeHtml(post.author_name || '')}</span>
      <span>${formatDate(post.created_at)}</span>
    </div>
    <h1 class="mb-5 text-4xl font-bold">${escapeHtml(post.title)}</h1>
    <div class="whitespace-pre-line leading-8 text-slate-700">${escapeHtml(post.content)}</div>
  `;
  await loadComments(id);
  const user = await getMe().catch(() => null);
  const hint = qs('commentHint');
  const form = qs('commentForm');
  if (!user) {
    hint.classList.remove('hidden');
    hint.innerHTML = 'Bạn cần <a href="/login.html" class="font-semibold underline">đăng nhập</a> để bình luận.';
  }
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!user) return window.location.href = '/login.html';
    const content = qs('commentContent').value.trim();
    if (!content) return;
    try {
      await api(`/posts/${id}/comments`, { method: 'POST', body: JSON.stringify({ content }) });
      qs('commentContent').value = '';
      await loadComments(id);
    } catch (err) {
      hint.classList.remove('hidden');
      hint.textContent = err.message;
    }
  }, { once: true });
}

async function loadComments(postId) {
  const comments = await api(`/posts/${postId}/comments`);
  qs('commentCount').textContent = `${comments.length} bình luận`;
  qs('comments').innerHTML = comments.length ? comments.map((c) => `
    <div class="rounded-2xl border p-4">
      <div class="mb-2 flex items-center justify-between gap-4">
        <b>${escapeHtml(c.author)}</b>
        <span class="text-sm text-slate-400">${formatDate(c.created_at)}</span>
      </div>
      <p class="leading-7 text-slate-700">${escapeHtml(c.content)}</p>
    </div>
  `).join('') : '<div class="rounded-2xl border border-dashed p-6 text-center text-slate-500">Chưa có bình luận.</div>';
}

function requireLogin(user) {
  if (!user) {
    window.location.href = '/login.html';
    return false;
  }
  return true;
}
function requireAdmin(user) {
  if (!requireLogin(user)) return false;
  if (user.role !== 'admin') {
    alert('Bạn không có quyền vào admin.');
    window.location.href = '/dashboard.html';
    return false;
  }
  return true;
}

function fillPostForm(post) {
  qs('postId').value = post.id || '';
  qs('title').value = post.title || '';
  qs('excerpt').value = post.excerpt || '';
  qs('image').value = post.image || '';
  qs('category').value = post.category || '';
  if (qs('status')) qs('status').value = post.status || 'published';
  qs('content').value = post.content || '';
}
function resetPostForm() {
  fillPostForm({});
  setMessage('postFormMessage', '', true);
}
window.resetPostForm = resetPostForm;

async function setupLoginPage() {
  const form = qs('loginForm');
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      const payload = { email: qs('email').value.trim(), password: qs('password').value };
      const data = await api('/auth/login', { method: 'POST', body: JSON.stringify(payload) });
      setMessage('formMessage', 'Đăng nhập thành công', true);
      window.location.href = data.user.role === 'admin' ? '/admin.html' : '/dashboard.html';
    } catch (err) {
      setMessage('formMessage', err.message, false);
    }
  });
}

async function setupRegisterPage() {
  const form = qs('registerForm');
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      await api('/auth/register', { method: 'POST', body: JSON.stringify({ name: qs('name').value.trim(), email: qs('email').value.trim(), password: qs('password').value }) });
      setMessage('formMessage', 'Đăng ký thành công. Mời đăng nhập.', true);
      setTimeout(() => { window.location.href = '/login.html'; }, 900);
    } catch (err) {
      setMessage('formMessage', err.message, false);
    }
  });
}

async function setupDashboardPage() {
  const user = await getMe().catch(() => null);
  if (!requireLogin(user)) return;
  qs('headerActions').innerHTML = headerButtons(user);
  qs('roleNote').innerHTML = user.role === 'admin'
    ? 'Bạn đang đăng nhập với <b>admin</b>. Bạn có thể viết bài ở đây và quản trị ở trang admin.'
    : 'Bạn đang đăng nhập với <b>author</b>. Bạn được tạo/sửa/xoá bài của chính mình nhưng <b>không được vào admin</b>.';

  const form = qs('postForm');
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      const payload = {
        title: qs('title').value.trim(),
        excerpt: qs('excerpt').value.trim(),
        image: qs('image').value.trim(),
        category: qs('category').value.trim(),
        status: qs('status').value,
        content: qs('content').value.trim()
      };
      const id = qs('postId').value;
      await api(id ? `/posts/${id}` : '/posts', { method: id ? 'PUT' : 'POST', body: JSON.stringify(payload) });
      setMessage('postFormMessage', 'Lưu bài viết thành công', true);
      resetPostForm();
      await loadMyPosts();
    } catch (err) {
      setMessage('postFormMessage', err.message, false);
    }
  });

  await loadMyPosts();
}

async function loadMyPosts() {
  const posts = await api('/my/posts');
  qs('myPostCount').textContent = `${posts.length}`;
  qs('myPosts').innerHTML = posts.length ? posts.map((post) => `
    <div class="rounded-2xl border p-4">
      <div class="mb-2 flex items-center justify-between gap-4">
        <div>
          <h3 class="text-lg font-semibold">${escapeHtml(post.title)}</h3>
          <p class="text-sm text-slate-500">${escapeHtml(post.status)} • ${formatDate(post.updated_at)}</p>
        </div>
        <div class="flex gap-2">
          <button onclick="editMyPost(${post.id})" class="rounded-xl bg-amber-400 px-4 py-2 text-white">Sửa</button>
          <button onclick="deleteMyPost(${post.id})" class="rounded-xl bg-rose-500 px-4 py-2 text-white">Xoá</button>
        </div>
      </div>
      <p class="line-clamp-2 text-slate-600">${escapeHtml(post.excerpt || '')}</p>
    </div>
  `).join('') : '<div class="rounded-2xl border border-dashed p-6 text-center text-slate-500">Bạn chưa có bài viết nào.</div>';
}

window.editMyPost = async function(id) {
  const post = await api(`/posts/${id}`);
  fillPostForm(post);
  window.scrollTo({ top: 0, behavior: 'smooth' });
};
window.deleteMyPost = async function(id) {
  if (!confirm('Xoá bài viết này?')) return;
  await api(`/posts/${id}`, { method: 'DELETE' });
  await loadMyPosts();
};

async function setupAdminPage() {
  const user = await getMe().catch(() => null);
  if (!requireAdmin(user)) return;
  qs('headerActions').innerHTML = headerButtons(user);
  await Promise.all([loadAdminUsers(), loadAdminPosts(), loadAdminComments(), loadAdminAbout()]);

  qs('aboutForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      const payload = {
        badge: qs('aboutBadge').value.trim(),
        title: qs('aboutTitle').value.trim(),
        highlight: qs('aboutHighlight').value.trim(),
        image: qs('aboutImage').value.trim(),
        description_1: qs('aboutDescription1').value.trim(),
        description_2: qs('aboutDescription2').value.trim(),
        description_3: qs('aboutDescription3').value.trim(),
        button_text: qs('aboutButtonText').value.trim(),
        button_link: qs('aboutButtonLink').value.trim()
      };
      await api('/about', { method: 'PUT', body: JSON.stringify(payload) });
      setMessage('aboutMessage', 'Đã lưu phần giới thiệu', true);
    } catch (err) {
      setMessage('aboutMessage', err.message, false);
    }
  });
}

async function loadAdminAbout() {
  const about = await api('/about');
  qs('aboutBadge').value = about.badge || '';
  qs('aboutTitle').value = about.title || '';
  qs('aboutHighlight').value = about.highlight || '';
  qs('aboutImage').value = about.image || '';
  qs('aboutDescription1').value = about.description_1 || '';
  qs('aboutDescription2').value = about.description_2 || '';
  qs('aboutDescription3').value = about.description_3 || '';
  qs('aboutButtonText').value = about.button_text || '';
  qs('aboutButtonLink').value = about.button_link || '';
}
window.clearAboutSection = async function() {
  if (!confirm('Làm trống phần giới thiệu?')) return;
  await api('/about', { method: 'DELETE' });
  await loadAdminAbout();
};

async function loadAdminUsers() {
  const users = await api('/admin/users');
  qs('userCount').textContent = `${users.length}`;
  qs('adminUsers').innerHTML = users.map((u) => `
    <div class="flex flex-col gap-3 rounded-2xl border p-4 md:flex-row md:items-center md:justify-between">
      <div>
        <h3 class="font-semibold">${escapeHtml(u.name)}</h3>
        <p class="text-sm text-slate-500">${escapeHtml(u.email)} • ${escapeHtml(u.role)}</p>
      </div>
      <div class="flex gap-2">
        <button onclick="changeRole(${u.id}, 'author')" class="rounded-xl border px-4 py-2 text-sm">Cho làm author</button>
        <button onclick="changeRole(${u.id}, 'admin')" class="rounded-xl bg-slate-900 px-4 py-2 text-sm text-white">Cho làm admin</button>
      </div>
    </div>
  `).join('');
}
window.changeRole = async function(id, role) {
  await api(`/admin/users/${id}/role`, { method: 'PUT', body: JSON.stringify({ role }) });
  await loadAdminUsers();
};

async function loadAdminPosts() {
  const posts = await api('/admin/posts');
  qs('adminPostCount').textContent = `${posts.length}`;
  qs('adminPosts').innerHTML = posts.map((p) => `
    <div class="rounded-2xl border p-4">
      <div class="mb-2 flex items-center justify-between gap-4">
        <div>
          <h3 class="text-lg font-semibold">${escapeHtml(p.title)}</h3>
          <p class="text-sm text-slate-500">${escapeHtml(p.author_name)} • ${escapeHtml(p.status)} • ${formatDate(p.updated_at)}</p>
        </div>
        <button onclick="adminDeletePost(${p.id})" class="rounded-xl bg-rose-500 px-4 py-2 text-white">Xoá</button>
      </div>
      <p class="text-slate-600">${escapeHtml(p.excerpt || '')}</p>
    </div>
  `).join('');
}
window.adminDeletePost = async function(id) {
  if (!confirm('Admin xoá bài viết này?')) return;
  await api(`/posts/${id}`, { method: 'DELETE' });
  await loadAdminPosts();
};

async function loadAdminComments() {
  const comments = await api('/admin/comments');
  qs('adminCommentCount').textContent = `${comments.length}`;
  qs('adminComments').innerHTML = comments.map((c) => `
    <div class="rounded-2xl border p-4">
      <div class="mb-2 flex items-center justify-between gap-4">
        <div>
          <h3 class="font-semibold">${escapeHtml(c.author)}</h3>
          <p class="text-sm text-slate-500">Bài: ${escapeHtml(c.post_title || '')} • ${formatDate(c.created_at)}</p>
        </div>
        <button onclick="adminDeleteComment(${c.id})" class="rounded-xl bg-rose-500 px-4 py-2 text-white">Xoá</button>
      </div>
      <p class="text-slate-700">${escapeHtml(c.content)}</p>
    </div>
  `).join('');
}
window.adminDeleteComment = async function(id) {
  if (!confirm('Xoá bình luận này?')) return;
  await api(`/comments/${id}`, { method: 'DELETE' });
  await loadAdminComments();
};
