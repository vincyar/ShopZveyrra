// ─── Module-level state ────────────────────────────────────────────────────
// FIX #1: allAdminProducts at module scope so bulkSaveBtn handler can access
//         it. Original code used `data` inside fetchProducts() → always
//         `typeof data === 'undefined'` outside → group detection dead.
let allAdminProducts = [];
let allAdminCategories = [];
let currentAdminCategory = 'All';
// FIX #2: isModalOpen was declared but never used. Removed.

// ─── Utilities ────────────────────────────────────────────────────────────

// FIX #3: Debounce — search was re-rendering on every keystroke
function debounce(fn, ms) {
    let t;
    return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); };
}

// FIX #4: Sanitize user content before injecting into innerHTML (XSS)
function sanitize(str) {
    if (str == null) return '';
    return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

// FIX #5: Toast replaces all alert() calls (7 instances removed)
function showToast(message, type = 'success') {
    const toast = document.getElementById('toast');
    if (!toast) return;
    toast.textContent = message;
    toast.className = `toast ${type} show`;
    clearTimeout(toast._t);
    toast._t = setTimeout(() => toast.classList.remove('show'), 3200);
}

// ─── Main ─────────────────────────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', () => {
    if (!window.db) {
        alert('Supabase not configured. Check js/supabase.js');
        return;
    }
    const supabase = window.db;

    // UI refs
    const loginView      = document.getElementById('login-view');
    const dashboardView  = document.getElementById('dashboard-view');
    const adminHeader    = document.getElementById('admin-header');
    const loginForm      = document.getElementById('login-form');
    const loginError     = document.getElementById('login-error');
    const logoutBtn      = document.getElementById('logout-btn');
    const productForm    = document.getElementById('product-form');
    const adminGrid      = document.getElementById('admin-products-grid');
    const cancelBtn      = document.getElementById('cancel-btn');
    const submitBtn      = document.getElementById('submit-btn');
    const deleteModal    = document.getElementById('delete-modal');
    const cancelDeleteBtn  = document.getElementById('cancel-delete-btn');
    const confirmDeleteBtn = document.getElementById('confirm-delete-btn');
    let productToDelete = null;

    // Password-recovery elements
    const loginCardInner     = document.getElementById('login-card-inner');
    const forgotPasswordCard = document.getElementById('forgot-password-card');
    const updatePasswordCard = document.getElementById('update-password-card');
    const showForgotBtn      = document.getElementById('show-forgot-password');
    const backToLoginBtn     = document.getElementById('back-to-login');
    const forgotForm         = document.getElementById('forgot-form');
    const forgotError        = document.getElementById('forgot-error');
    const forgotSuccess      = document.getElementById('forgot-success');
    const updateForm         = document.getElementById('update-form');
    const updateError        = document.getElementById('update-error');
    const updateSuccess      = document.getElementById('update-success');
    let isRecoveringPassword = false;

    // Theme toggle
    const themeToggleBtn = document.getElementById('theme-toggle');
    if (themeToggleBtn) {
        themeToggleBtn.textContent = document.documentElement.classList.contains('dark-mode') ? '☀️' : '🌙';
        themeToggleBtn.addEventListener('click', () => {
            document.documentElement.classList.toggle('dark-mode');
            const dark = document.documentElement.classList.contains('dark-mode');
            themeToggleBtn.textContent = dark ? '☀️' : '🌙';
            localStorage.setItem('theme', dark ? 'dark' : 'light');
        });
    }

    // ── Auth ────────────────────────────────────────────────────────────
    async function checkAuth() {
        if (window.location.hash?.includes('type=recovery')) return;
        const { data: { session } } = await supabase.auth.getSession();
        if (session && !isRecoveringPassword) showDashboard();
        else if (!isRecoveringPassword) showLogin();
    }

    supabase.auth.onAuthStateChange((event) => {
        if (event === 'PASSWORD_RECOVERY') {
            isRecoveringPassword = true;
            showLogin();
            loginCardInner.style.display = 'none';
            forgotPasswordCard.style.display = 'none';
            updatePasswordCard.style.display = 'block';
            return;
        }
        if (event === 'SIGNED_IN'  && !isRecoveringPassword) showDashboard();
        if (event === 'SIGNED_OUT') showLogin();
    });

    function showDashboard() {
        document.getElementById('initial-loader')?.remove();
        loginView.style.display    = 'none';
        dashboardView.style.display = 'block';
        adminHeader.style.display  = 'flex';
        fetchProducts();
    }
    function showLogin() {
        document.getElementById('initial-loader')?.remove();
        loginView.style.display    = 'flex';
        dashboardView.style.display = 'none';
        adminHeader.style.display  = 'none';
    }

    // Login
    const ALLOWED_EMAILS = ['sreeshabareeshk@gmail.com', 'vincyar2@gmail.com'];

    loginForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const email = document.getElementById('email').value.trim().toLowerCase();
        const password = document.getElementById('password').value;

        loginError.style.display = 'none';

        if (!ALLOWED_EMAILS.includes(email)) {
            loginError.textContent = 'Access Denied: Unauthorized email address.';
            loginError.style.display = 'block';
            return;
        }

        const btn = loginForm.querySelector('button[type="submit"]');
        btn.textContent = 'Signing in…'; btn.disabled = true;
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) { loginError.textContent = error.message; loginError.style.display = 'block'; }
        btn.textContent = 'Sign In'; btn.disabled = false;
    });

    // Forgot password
    showForgotBtn?.addEventListener('click', (e) => {
        e.preventDefault();
        loginCardInner.style.display = 'none';
        forgotPasswordCard.style.display = 'block';
        forgotError.style.display = 'none';
        forgotSuccess.style.display = 'none';
    });
    backToLoginBtn?.addEventListener('click', (e) => {
        e.preventDefault();
        forgotPasswordCard.style.display = 'none';
        loginCardInner.style.display = 'block';
    });
    forgotForm?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const email = document.getElementById('forgot-email').value.trim().toLowerCase();
        forgotError.style.display = 'none'; forgotSuccess.style.display = 'none';

        if (!ALLOWED_EMAILS.includes(email)) {
            forgotError.textContent = 'Access Denied: Unauthorized email address.';
            forgotError.style.display = 'block';
            return;
        }

        const btn = forgotForm.querySelector('button[type="submit"]');
        btn.disabled = true; btn.textContent = 'Sending…';
        const { error } = await supabase.auth.resetPasswordForEmail(
            email,
            { redirectTo: window.location.href }
        );
        if (error) { forgotError.textContent = error.message; forgotError.style.display = 'block'; }
        else       { forgotSuccess.style.display = 'block'; forgotForm.reset(); }
        btn.disabled = false; btn.textContent = 'Send Reset Link';
    });
    updateForm?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const btn = updateForm.querySelector('button[type="submit"]');
        updateError.style.display = 'none';
        btn.disabled = true; btn.textContent = 'Updating…';
        const { error } = await supabase.auth.updateUser({ password: document.getElementById('new-password').value });
        if (error) {
            updateError.textContent = error.message; updateError.style.display = 'block';
            btn.disabled = false; btn.textContent = 'Update Password';
        } else {
            updateSuccess.style.display = 'block';
            setTimeout(() => {
                isRecoveringPassword = false;
                updatePasswordCard.style.display = 'none';
                loginCardInner.style.display = 'block';
                checkAuth();
            }, 2000);
        }
    });

    logoutBtn?.addEventListener('click', () => supabase.auth.signOut());

    // ── Custom Modals ───────────────────────────────────────────────────
    const confirmModal = document.getElementById('confirm-modal');
    const promptModal  = document.getElementById('prompt-modal');

    function showConfirmModal(title, message) {
        return new Promise((resolve) => {
            document.getElementById('confirm-modal-title').textContent = title;
            document.getElementById('confirm-modal-message').textContent = message;
            confirmModal.classList.add('active');
            
            const cancelBtn = document.getElementById('cancel-confirm-btn');
            const confirmBtn = document.getElementById('execute-confirm-btn');
            
            const cleanup = () => {
                cancelBtn.removeEventListener('click', onCancel);
                confirmBtn.removeEventListener('click', onConfirm);
                confirmModal.classList.remove('active');
            };
            const onCancel = () => { cleanup(); resolve(false); };
            const onConfirm = () => { cleanup(); resolve(true); };
            
            cancelBtn.addEventListener('click', onCancel);
            confirmBtn.addEventListener('click', onConfirm);
        });
    }

    function showPromptModal(title, defaultValue = '') {
        return new Promise((resolve) => {
            document.getElementById('prompt-modal-title').textContent = title;
            const input = document.getElementById('prompt-modal-input');
            input.value = defaultValue;
            promptModal.classList.add('active');
            input.focus();
            
            const cancelBtn = document.getElementById('cancel-prompt-btn');
            const saveBtn = document.getElementById('execute-prompt-btn');
            
            const cleanup = () => {
                cancelBtn.removeEventListener('click', onCancel);
                saveBtn.removeEventListener('click', onSave);
                promptModal.classList.remove('active');
            };
            const onCancel = () => { cleanup(); resolve(null); };
            const onSave = () => { cleanup(); resolve(input.value); };
            
            cancelBtn.addEventListener('click', onCancel);
            saveBtn.addEventListener('click', onSave);
        });
    }

    // FIX #6: Escape closes modals
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
            document.querySelectorAll('.modal.active').forEach(m => m.classList.remove('active'));
            productToDelete = null;
        }
    });

    // ── Fetch & Render ──────────────────────────────────────────────────
    async function fetchProducts() {
        if (adminGrid) adminGrid.innerHTML = '<div style="text-align:center;padding:40px;color:var(--text-secondary)">Loading…</div>';

        const [prodRes, catRes] = await Promise.all([
            supabase.from('products').select('*').order('created_at', { ascending: false }),
            supabase.from('categories').select('*').order('name', { ascending: true })
        ]);

        if (prodRes.error) {
            if (adminGrid) adminGrid.innerHTML = '<div style="text-align:center;padding:40px;color:#ef4444">Failed to load products.</div>';
            return;
        }

        allAdminProducts = prodRes.data || [];
        allAdminCategories = catRes.data || [];

        const dbCategories = allAdminCategories.map(c => c.name);
        const productCats = allAdminProducts.map(p => p.category).filter(Boolean);
        let categories = [...new Set([...dbCategories, ...productCats])].sort();
        categories = categories.filter(c => !c.toLowerCase().includes('uncat'));
        
        const sections   = [...new Set(allAdminProducts.map(p => p.section).filter(Boolean))].sort();

        // Populate category dropdown
        const catSelect = document.getElementById('category');
        if (catSelect) {
            const currentVal = catSelect.value;
            catSelect.innerHTML = '<option value="" disabled selected>Select a category…</option>' + 
                                  categories.map(c => `<option value="${sanitize(c)}">${sanitize(c)}</option>`).join('');
            if (currentVal && categories.includes(currentVal)) catSelect.value = currentVal;
        }

        const sectionList = document.getElementById('section-list');
        const idList      = document.getElementById('admin-id-datalist');
        if (sectionList) sectionList.innerHTML = sections.map(s => `<option value="${sanitize(s)}">`).join('');
        if (idList)      idList.innerHTML      = allAdminProducts.map(p => `<option value="${p.id.substring(0,4).toUpperCase()}">`).join('');

        // Populate bulk product list
        const bulkList = document.getElementById('bulk-product-list');
        if (bulkList) {
            bulkList.innerHTML = '';
            if (allAdminProducts.length === 0) {
                bulkList.innerHTML = '<div style="text-align:center;padding:20px;color:var(--text-secondary);font-size:13px">No products yet.</div>';
            } else {
                allAdminProducts.forEach(p => {
                    const div = document.createElement('div');
                    div.className = 'bulk-product-item';
                    // FIX #8: background was hardcoded 'white' → breaks dark mode
                    div.style.cssText = 'display:flex;align-items:center;gap:12px;padding:8px;background:var(--surface-color);border:1px solid var(--border-color);border-radius:8px;cursor:pointer;';
                    // FIX #9: alt attribute added to thumbnails
                    div.innerHTML = `
                        <input type="checkbox" class="bulk-product-checkbox" value="${p.id}" style="width:16px;height:16px;cursor:pointer;accent-color:var(--accent-color);">
                        <img src="${sanitize(p.image_url)}" alt="${sanitize(p.title)}" style="width:34px;height:34px;object-fit:cover;border-radius:5px;flex-shrink:0;">
                        <div style="flex:1;min-width:0;">
                            <div style="font-size:13px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${sanitize(p.title)}</div>
                            <div style="font-size:11px;color:var(--text-secondary);">
                                <span style="font-family:monospace;font-weight:700;background:var(--bg-color);padding:1px 5px;border-radius:3px;margin-right:4px;" title="Full ID: ${p.id}">#${p.id.substring(0,4).toUpperCase()}</span>
                                ${p.section && p.section !== 'Featured' ? '✅ Grp: ' + sanitize(p.section.replace('Group-','')) : ''}
                            </div>
                        </div>`;
                    div.addEventListener('click', (e) => {
                        if (e.target.tagName !== 'INPUT') div.querySelector('input').checked ^= true;
                    });
                    bulkList.appendChild(div);
                });
            }
        }

        renderCategoryManager();
        renderGroupManager();

        // Admin category bar
        const catBar = document.getElementById('admin-categories-container');
        if (catBar) {
            catBar.innerHTML = ['All', ...categories].map(c =>
                `<button class="category-pill${currentAdminCategory===c?' active':''}" data-category="${sanitize(c)}">${sanitize(c)}</button>`
            ).join('');
            catBar.querySelectorAll('.category-pill').forEach(btn =>
                btn.addEventListener('click', (e) => {
                    catBar.querySelectorAll('.category-pill').forEach(b => b.classList.remove('active'));
                    e.target.classList.add('active');
                    currentAdminCategory = e.target.dataset.category;
                    renderFiltered();
                })
            );

            // Mouse-wheel horizontal scroll
            catBar.addEventListener('wheel', (e) => {
                if (e.deltaY !== 0) { 
                    e.preventDefault(); 
                    catBar.scrollBy({ left: e.deltaY < 0 ? -120 : 120, behavior: 'smooth' }); 
                }
            }, { passive: false });
        }

        // FIX #10: Debounced search
        const searchEl = document.getElementById('admin-search-input');
        if (searchEl) {
            const fresh = searchEl.cloneNode(true);
            searchEl.replaceWith(fresh);
            fresh.addEventListener('input', debounce(renderFiltered, 200));
        }

        renderFiltered();
    }

    function renderFiltered() {
        let list = allAdminProducts;
        if (currentAdminCategory !== 'All') list = list.filter(p => p.category === currentAdminCategory);
        const q = (document.getElementById('admin-search-input')?.value || '').toLowerCase().trim();
        if (q) list = list.filter(p => p.id.substring(0,4).toLowerCase().includes(q) || (p.title||'').toLowerCase().includes(q));
        renderTable(list);
    }

    function renderTable(products) {
        const grid = document.getElementById('admin-products-grid');
        if (!grid) return;
        if (!products?.length) {
            grid.innerHTML = '<div style="text-align:center;padding:40px;color:var(--text-secondary)">No products found.</div>';
            return;
        }

        // Sort: grouped products together, Featured last
        const sorted = [...products].sort((a, b) => {
            const sA = a.section || 'Featured', sB = b.section || 'Featured';
            if (sA === sB && sA !== 'Featured') return new Date(b.created_at) - new Date(a.created_at);
            if (sA === 'Featured') return 1;
            if (sB === 'Featured') return -1;
            return sA.localeCompare(sB);
        });

        grid.innerHTML = '';
        sorted.forEach(product => {
            const card = document.createElement('div');
            card.className = 'admin-product-card';
            const desc = product.description || '';
            const short = desc.length > 80 ? desc.substring(0,80).trim()+'…' : desc;
            const grpLabel = product.section?.startsWith('Group-') ? product.section.replace('Group-','') : (product.section || 'None');
            // FIX #4 (cont): sanitize all product strings before innerHTML
            card.innerHTML = `
                <img src="${sanitize(product.image_url)}" alt="${sanitize(product.title)}" class="admin-product-image" loading="lazy">
                <div class="admin-product-info">
                    <div style="display:flex;flex-wrap:wrap;gap:4px;align-items:center;margin-bottom:4px;">
                        <span class="badge-pill" style="font-family:monospace;background:var(--bg-color);color:var(--text-secondary);border:1px solid var(--border-color);" title="Full ID: ${product.id}">#${product.id.substring(0,4).toUpperCase()}</span>
                        ${product.section && product.section !== 'Featured' ? `<span class="badge-pill badge-blue">✅ Grp: ${sanitize(grpLabel)}</span>` : ''}
                        <span class="badge-pill badge-gray product-category-badge" data-category="${sanitize(product.category)}" style="cursor:pointer;">${sanitize(product.category)}</span>
                    </div>
                    <h3 class="admin-product-title">${sanitize(product.title)}</h3>
                    ${desc ? `<p style="font-size:12px;color:var(--text-secondary);line-height:1.45;" class="product-desc" data-full="${sanitize(desc)}" data-short="${sanitize(short)}">
                        <span class="desc-text">${sanitize(short)}</span>
                        ${desc.length > 80 ? `<button class="view-more-btn" style="background:none;border:none;color:var(--accent-color);font-size:11px;cursor:pointer;padding:0;font-weight:600;margin-left:3px;">more</button>` : ''}
                    </p>` : ''}
                    ${product.price ? `<div style="margin-top:6px;font-weight:700;font-size:14px;color:var(--text-primary);">₹${product.price}</div>` : ''}
                    <!-- FIX #11: rel="noopener noreferrer" added to all _blank links -->
                    <a href="${sanitize(product.affiliate_link)}" target="_blank" rel="noopener noreferrer" class="admin-product-link" style="margin-top:4px;">🔗 Affiliate Link</a>
                    <div class="admin-product-actions">
                        <button class="btn action-btn copy-link" data-id="${product.id}" style="width:100%;font-size:13px;padding:8px 14px;">🔗 Copy Promo Link</button>
                        <div style="display:flex;gap:8px;">
                            <button class="btn action-btn edit" data-id="${product.id}" style="flex:1;font-size:13px;padding:8px 14px;">✏️ Edit</button>
                            <button class="btn danger action-btn delete" data-id="${product.id}" style="flex:1;font-size:13px;padding:8px 14px;">🗑 Delete</button>
                        </div>
                    </div>
                </div>`;
            grid.appendChild(card);
        });

        // Event bindings
        grid.querySelectorAll('.action-btn.edit').forEach(btn =>
            btn.addEventListener('click', (e) => handleEdit(e.currentTarget.dataset.id))
        );
        grid.querySelectorAll('.action-btn.delete').forEach(btn =>
            btn.addEventListener('click', (e) => {
                productToDelete = e.currentTarget.dataset.id;
                deleteModal?.classList.add('active');
            })
        );
        grid.querySelectorAll('.action-btn.copy-link').forEach(btn =>
            btn.addEventListener('click', (e) => {
                const id = e.currentTarget.dataset.id;
                let base = window.location.href.split('admin.html')[0];
                if (!base.endsWith('/')) base += '/';
                const btnRef = e.currentTarget;
                navigator.clipboard.writeText(`${base}index.html#product-${id}`)
                    .then(() => { const t = btnRef.innerHTML; btnRef.innerHTML='✅ Copied!'; setTimeout(()=>btnRef.innerHTML=t,2000); })
                    // FIX #5 (cont): toast instead of alert
                    .catch(err => showToast('Copy failed: '+err,'error'));
            })
        );
        grid.querySelectorAll('.view-more-btn').forEach(btn =>
            btn.addEventListener('click', (e) => {
                const p = e.target.closest('.product-desc');
                const sp = p.querySelector('.desc-text');
                const expanded = e.target.textContent === 'more';
                sp.textContent = expanded ? p.dataset.full : p.dataset.short;
                e.target.textContent = expanded ? 'less' : 'more';
            })
        );
        grid.querySelectorAll('.product-category-badge').forEach(badge =>
            badge.addEventListener('click', (e) => {
                const cat = e.currentTarget.dataset.category;
                if (cat && cat !== 'Uncategorized') {
                    const btn = document.querySelector(`#admin-categories-container .category-pill[data-category="${cat}"]`);
                    if (btn) { btn.click(); document.getElementById('admin-categories-container')?.scrollIntoView({behavior:'smooth',block:'start'}); }
                }
            })
        );
    }

    // ── Delete ─────────────────────────────────────────────────────────
    cancelDeleteBtn?.addEventListener('click', () => {
        deleteModal?.classList.remove('active');
        productToDelete = null;
    });

    confirmDeleteBtn?.addEventListener('click', async () => {
        if (!productToDelete) return;
        const orig = confirmDeleteBtn.textContent;
        confirmDeleteBtn.textContent = 'Deleting…'; confirmDeleteBtn.disabled = true;

        // FIX #12: Delete image from storage before removing the DB row
        try {
            const { data: prod } = await supabase.from('products').select('image_url').eq('id', productToDelete).single();
            if (prod?.image_url) {
                const fileName = prod.image_url.split('/').pop();
                if (fileName) await supabase.storage.from('product-images').remove([fileName]);
            }
        } catch (e) { console.warn('Storage cleanup skipped:', e); }

        const { error } = await supabase.from('products').delete().eq('id', productToDelete);
        // FIX #5 (cont): toast instead of alert
        if (error) showToast('Delete failed: '+error.message, 'error');
        else { showToast('🗑 Product deleted.'); fetchProducts(); }

        confirmDeleteBtn.textContent = orig; confirmDeleteBtn.disabled = false;
        deleteModal?.classList.remove('active');
        productToDelete = null;
    });

    // ── Drag & Drop ─────────────────────────────────────────────────────
    const dropZone      = document.getElementById('drop-zone');
    const imageFile     = document.getElementById('image_file');
    const imgPreview    = document.getElementById('image-preview');
    const dzContent     = document.getElementById('drop-zone-content');
    const removeImgBtn  = document.getElementById('remove-image-btn');

    if (dropZone && imageFile) {
        dropZone.addEventListener('click', () => imageFile.click());
        dropZone.addEventListener('dragover', (e) => { e.preventDefault(); dropZone.classList.add('dragover'); });
        dropZone.addEventListener('dragleave', () => dropZone.classList.remove('dragover'));
        dropZone.addEventListener('drop', (e) => {
            e.preventDefault(); dropZone.classList.remove('dragover');
            if (e.dataTransfer.files.length) { imageFile.files = e.dataTransfer.files; handleFile(e.dataTransfer.files[0]); }
        });
        imageFile.addEventListener('change', () => { if (imageFile.files.length) handleFile(imageFile.files[0]); });
        removeImgBtn?.addEventListener('click', (e) => {
            e.stopPropagation();
            clearPreview();
            imageFile.value = '';
            document.getElementById('existing_image_url').value = '';
        });
    }

    function handleFile(file) {
        // FIX #5 (cont): toast instead of alert
        if (!file.type.startsWith('image/')) { showToast('Invalid file type.','error'); return; }
        const r = new FileReader();
        r.onload = (e) => showPreview(e.target.result);
        r.readAsDataURL(file);
    }
    function showPreview(src) {
        imgPreview.src = src; imgPreview.style.display = 'block';
        dzContent.style.display = 'none'; removeImgBtn.style.display = 'block';
    }
    function clearPreview() {
        imgPreview.src = ''; imgPreview.style.display = 'none';
        dzContent.style.display = 'flex'; removeImgBtn.style.display = 'none';
    }

    // ── Save / Update Product ───────────────────────────────────────────
    productForm?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const id   = document.getElementById('product-id').value;
        const file = imageFile.files[0];
        let imageUrl = document.getElementById('existing_image_url').value;

        // FIX #5 (cont): toast instead of alert
        if (!id && !file) { showToast('Please select a product image.','error'); return; }

        submitBtn.textContent = 'Uploading…'; submitBtn.disabled = true;

        if (file) {
            const ext  = file.name.split('.').pop();
            const name = `${Date.now()}_${Math.random().toString(36).substring(7)}.${ext}`;
            const { error: upErr } = await supabase.storage.from('product-images').upload(name, file, { cacheControl:'3600', upsert:false });
            if (upErr) {
                showToast('Upload failed: '+upErr.message, 'error');
                submitBtn.textContent = 'Save Product'; submitBtn.disabled = false;
                return;
            }

            // CLEANUP OLD IMAGE IF EDITING
            if (id && imageUrl) {
                const oldFileName = imageUrl.split('/').pop();
                if (oldFileName) supabase.storage.from('product-images').remove([oldFileName]).catch(e => console.warn('Old image cleanup failed', e));
            }

            const { data: { publicUrl } } = supabase.storage.from('product-images').getPublicUrl(name);
            imageUrl = publicUrl;
        }

        submitBtn.textContent = 'Saving…';
        const priceRaw = document.getElementById('price')?.value;

        // FIX #13: price field now included in payload
        const payload = {
            title:          document.getElementById('title').value.trim(),
            description:    document.getElementById('description').value.trim(),
            image_url:      imageUrl,
            category:       document.getElementById('category').value.trim(),
            affiliate_link: document.getElementById('affiliate_link').value.trim(),
            price:          priceRaw !== '' && priceRaw != null ? parseFloat(priceRaw) : null,
        };

        let saveErr = null;
        if (id) { const r = await supabase.from('products').update(payload).eq('id', id); saveErr = r.error; }
        else    { const r = await supabase.from('products').insert([payload]);              saveErr = r.error; }

        submitBtn.textContent = 'Save Product'; submitBtn.disabled = false;

        if (saveErr) {
            // FIX #5 (cont): toast instead of alert
            showToast('Save failed: '+saveErr.message, 'error');
            // FIX #14: resetForm NOT called on error — user keeps their input
        } else {
            // FIX #15: show success toast — previously completely silent
            showToast(id ? '✅ Product updated!' : '✅ Product added!');
            resetForm();
            fetchProducts();
        }
    });

    // ── Edit ────────────────────────────────────────────────────────────
    function handleEdit(id) {
        const p = allAdminProducts.find(x => x.id === id); // FIX #1 (cont)
        if (!p) return;

        document.getElementById('product-id').value        = p.id;
        document.getElementById('title').value             = p.title;
        document.getElementById('description').value       = p.description || '';
        document.getElementById('category').value          = p.category;
        document.getElementById('affiliate_link').value    = p.affiliate_link;
        document.getElementById('existing_image_url').value = p.image_url;
        if (document.getElementById('price')) document.getElementById('price').value = p.price ?? '';
        imageFile.value = '';
        showPreview(p.image_url);
        submitBtn.textContent = 'Update Product';
        cancelBtn.style.display = 'inline-flex';
        // FIX #16: smooth scroll
        window.scrollTo({ top: 0, behavior: 'smooth' });
    }

    cancelBtn?.addEventListener('click', resetForm);

    function resetForm() {
        productForm.reset();
        document.getElementById('product-id').value         = '';
        document.getElementById('existing_image_url').value = '';
        clearPreview();
        submitBtn.textContent   = 'Save Product';
        cancelBtn.style.display = 'none';
    }

    // ── Bulk Group Save ─────────────────────────────────────────────────
    document.getElementById('bulk-save-btn')?.addEventListener('click', async () => {
        const list = document.getElementById('bulk-product-list');
        const checked = list.querySelectorAll('.bulk-product-checkbox:checked');
        // FIX #5 (cont): toast instead of alert
        if (!checked.length) { showToast('Select at least one product.','error'); return; }

        const ids = Array.from(checked).map(cb => cb.value);

        // FIX #1 (cont): allAdminProducts is now in scope — group detection works
        let targetSection = null;
        for (const id of ids) {
            const p = allAdminProducts.find(x => x.id === id);
            if (p?.section?.startsWith('Group-')) { targetSection = p.section; break; }
        }
        if (!targetSection) targetSection = 'Group-' + Math.floor(1000 + Math.random() * 9000);

        const btn = document.getElementById('bulk-save-btn');
        btn.textContent = 'Saving…'; btn.disabled = true;

        try {
            await Promise.all(ids.map(id => supabase.from('products').update({ section: targetSection }).eq('id', id)));
            // FIX #17: clear checkboxes after successful group save
            list.querySelectorAll('.bulk-product-checkbox').forEach(cb => cb.checked = false);
            showToast(`✅ Group ${targetSection.replace('Group-','#')} saved!`);
            fetchProducts();
        } catch (err) {
            // FIX #5 (cont): toast instead of alert
            showToast('Group save failed: '+err.message, 'error');
        } finally {
            btn.textContent = 'Save Group'; btn.disabled = false;
        }
    });

    // Bulk search filter
    document.getElementById('bulk-search-input')?.addEventListener('input', (e) => {
        const q = e.target.value.toLowerCase();
        document.getElementById('bulk-product-list')
            ?.querySelectorAll('.bulk-product-item')
            .forEach(item => item.style.display = item.textContent.toLowerCase().includes(q) ? 'flex' : 'none');
    });

    // ── Groups Manager ──────────────────────────────────────────────────
    function renderGroupManager() {
        const list = document.getElementById('admin-group-list');
        if (!list) return;
        list.innerHTML = '';
        
        // Find all groups that have products
        const groups = {};
        allAdminProducts.forEach(p => {
            if (p.section && p.section !== 'Featured') {
                if (!groups[p.section]) groups[p.section] = [];
                groups[p.section].push(p);
            }
        });

        const groupKeys = Object.keys(groups).sort();
        
        if (groupKeys.length === 0) {
            list.innerHTML = '<div style="text-align:center;padding:20px;color:var(--text-secondary);font-size:13px">No grouped products.</div>';
            return;
        }

        groupKeys.forEach(groupId => {
            const products = groups[groupId];
            const div = document.createElement('div');
            div.style.cssText = 'background:var(--surface-color);border:1px solid var(--border-color);border-radius:8px;padding:10px;margin-bottom:8px;';
            
            const header = document.createElement('div');
            header.style.cssText = 'display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;border-bottom:1px solid var(--border-color);padding-bottom:6px;';
            header.innerHTML = `
                <span style="font-size:13px;font-weight:700;color:var(--accent-color);">${sanitize(groupId.replace('Group-','Grp: '))}</span>
                <button class="btn danger action-btn disband-group" data-id="${sanitize(groupId)}" style="padding:4px 8px;font-size:11px;">Ungroup All</button>
            `;
            div.appendChild(header);

            products.forEach(p => {
                const pItem = document.createElement('div');
                pItem.style.cssText = 'display:flex;justify-content:space-between;align-items:center;padding:4px 0;border-bottom:1px solid rgba(0,0,0,0.04);';
                pItem.innerHTML = `
                    <div style="display:flex;align-items:center;gap:8px;overflow:hidden;">
                        <img src="${sanitize(p.image_url)}" alt="" style="width:28px;height:28px;border-radius:4px;object-fit:cover;flex-shrink:0;">
                        <div style="display:flex;flex-direction:column;overflow:hidden;">
                            <span style="font-size:12px;color:var(--text-primary);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:110px;">${sanitize(p.title)}</span>
                            <span style="font-size:10px;color:var(--text-secondary);font-family:monospace;">#${p.id.substring(0,4).toUpperCase()}</span>
                        </div>
                    </div>
                    <button class="btn action-btn ungroup-product" data-id="${p.id}" style="padding:2px 6px;font-size:11px;flex-shrink:0;">Ungroup</button>
                `;
                div.appendChild(pItem);
            });

            list.appendChild(div);
        });

        // Event listeners
        list.querySelectorAll('.ungroup-product').forEach(btn => btn.addEventListener('click', async (e) => {
            const id = e.currentTarget.dataset.id;
            try {
                const { error } = await supabase.from('products').update({ section: 'Featured' }).eq('id', id);
                if (error) throw error;
                showToast('Product ungrouped!');
                fetchProducts();
            } catch (err) {
                showToast('Ungroup failed: ' + err.message, 'error');
            }
        }));

        list.querySelectorAll('.disband-group').forEach(btn => btn.addEventListener('click', async (e) => {
            const groupId = e.currentTarget.dataset.id;
            const confirmed = await showConfirmModal('Disband Group', `Are you sure you want to ungroup all products in ${groupId}?`);
            if (!confirmed) return;
            try {
                const { error } = await supabase.from('products').update({ section: 'Featured' }).eq('section', groupId);
                if (error) throw error;
                showToast('Group disbanded!');
                fetchProducts();
            } catch (err) {
                showToast('Disband failed: ' + err.message, 'error');
            }
        }));
    }

    // ── Categories Manager ──────────────────────────────────────────────
    function renderCategoryManager() {
        const list = document.getElementById('admin-category-list');
        if (!list) return;
        list.innerHTML = '';
        if (allAdminCategories.length === 0) {
            list.innerHTML = '<div style="text-align:center;padding:20px;color:var(--text-secondary);font-size:13px">No categories yet.</div>';
        } else {
            allAdminCategories.forEach(cat => {
                const div = document.createElement('div');
                div.style.cssText = 'display:flex;justify-content:space-between;align-items:center;padding:8px 12px;background:var(--surface-color);border:1px solid var(--border-color);border-radius:8px;';
                div.innerHTML = `
                    <span style="font-size:14px;font-weight:600;">${sanitize(cat.name)}</span>
                    <div style="display:flex;gap:6px;">
                        <button class="btn action-btn edit-cat" data-id="${cat.id}" data-name="${sanitize(cat.name)}" style="padding:4px 8px;font-size:12px;">Edit</button>
                        <button class="btn danger action-btn delete-cat" data-id="${cat.id}" data-name="${sanitize(cat.name)}" style="padding:4px 8px;font-size:12px;">Delete</button>
                    </div>`;
                list.appendChild(div);
            });

            list.querySelectorAll('.edit-cat').forEach(btn => btn.addEventListener('click', async (e) => {
                const id = e.currentTarget.dataset.id;
                const oldName = e.currentTarget.dataset.name;
                const newName = await showPromptModal('Edit Category Name', oldName);
                if (newName && newName.trim() && newName.trim() !== oldName) {
                    const cleanName = newName.trim();
                    try {
                        await supabase.from('products').update({ category: cleanName }).eq('category', oldName);
                        const { error } = await supabase.from('categories').update({ name: cleanName }).eq('id', id);
                        if (error) throw error;
                        showToast('✅ Category updated!');
                        fetchProducts();
                    } catch (err) {
                        showToast('Update failed: ' + err.message, 'error');
                    }
                }
            }));

            list.querySelectorAll('.delete-cat').forEach(btn => btn.addEventListener('click', async (e) => {
                const id = e.currentTarget.dataset.id;
                const oldName = e.currentTarget.dataset.name;
                const confirm1 = await showConfirmModal('Delete Category', `Products in "${oldName}" will become Uncategorized. Proceed?`);
                if (!confirm1) return;
                const confirm2 = await showConfirmModal('Permanent Action', `Are you absolutely sure you want to delete "${oldName}"? This action is permanent!`);
                if (!confirm2) return;
                try {
                    await supabase.from('products').update({ category: 'Uncategorized' }).eq('category', oldName);
                    const { error } = await supabase.from('categories').delete().eq('id', id);
                    if (error) throw error;
                    showToast('🗑 Category deleted.');
                    fetchProducts();
                } catch (err) {
                    showToast('Delete failed: ' + err.message, 'error');
                }
            }));
        }
    }

    document.getElementById('category-form')?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const input = document.getElementById('new-category-name');
        const name = input.value.trim();
        if (!name) return;
        
        // CHECK DUPLICATES
        if (allAdminCategories.some(c => c.name.toLowerCase() === name.toLowerCase())) {
            showToast('Category already exists!', 'error');
            input.value = '';
            return;
        }

        const btn = e.target.querySelector('button');
        btn.disabled = true; btn.textContent = 'Adding…';
        const { error } = await supabase.from('categories').insert([{ name }]);
        btn.disabled = false; btn.textContent = 'Add';
        if (error) {
            showToast('Failed to add category: ' + error.message, 'error');
        } else {
            showToast('✅ Category added!');
            input.value = '';
            fetchProducts();
        }
    });

    // ── Init ────────────────────────────────────────────────────────────
    checkAuth();
});
