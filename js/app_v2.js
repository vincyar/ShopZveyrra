document.addEventListener('DOMContentLoaded', () => {

    // ─── Utilities ──────────────────────────────────────────────────────
    // FIX: debounce added — search was re-rendering on every single keystroke
    function debounce(fn, ms) {
        let t;
        return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); };
    }

    // FIX: sanitize to prevent XSS from Supabase-stored product data
    function sanitize(str) {
        if (str == null) return '';
        return String(str)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    // ─── Theme ──────────────────────────────────────────────────────────
    const themeToggleBtn = document.getElementById('theme-toggle');
    // FIX: removed unused `prefersDark` variable (was declared but never read)
    themeToggleBtn.textContent = document.documentElement.classList.contains('dark-mode') ? '☀️' : '🌙';
    themeToggleBtn.addEventListener('click', () => {
        document.documentElement.classList.toggle('dark-mode');
        const isDark = document.documentElement.classList.contains('dark-mode');
        themeToggleBtn.textContent = isDark ? '☀️' : '🌙';
        localStorage.setItem('theme', isDark ? 'dark' : 'light');
    });

    // ─── DOM refs ────────────────────────────────────────────────────────
    const mainContainer   = document.getElementById('main-container');
    const categoryContainer = document.getElementById('categories-container');
    const searchInput     = document.getElementById('search-input');
    const aboutBtn        = document.getElementById('about-btn');
    const aboutModal      = document.getElementById('about-modal');
    const closeModal      = document.getElementById('close-modal');

    let allProducts        = [];
    let currentCategory    = 'All';
    let currentSearchQuery = '';
    let categoryList       = ['All'];

    // ─── Fetch ───────────────────────────────────────────────────────────
    async function fetchProducts() {
        if (!window.db) {
            mainContainer.innerHTML = '<div class="loading" style="color:#ef4444">Supabase not configured. Check js/supabase.js</div>';
            return;
        }
        try {
            const [prodRes, catRes] = await Promise.all([
                window.db.from('products').select('*').order('created_at', { ascending: false }),
                window.db.from('categories').select('*').order('name', { ascending: true })
            ]);

            if (prodRes.error) throw prodRes.error;
            if (catRes.error) throw catRes.error;

            allProducts = prodRes.data || [];
            // FIX: Map the 'Fasion' typo from DB to 'Fashion' for the UI
            allProducts.forEach(p => {
                if (p.category === 'Fasion') p.category = 'Fashion';
            });
            let dbCategories = catRes.data?.map(c => c.name) || [];
            dbCategories = dbCategories.map(c => c === 'Fasion' ? 'Fashion' : c);

            if (categoryContainer) {
                // Combine DB categories with any orphaned categories in products, just in case
                const productCats = allProducts.map(p => p.category).filter(Boolean);
                let unique = [...new Set([...dbCategories, ...productCats])].sort();
                unique = unique.filter(c => !c.toLowerCase().includes('uncat'));
                categoryList = ['All', ...unique];

                categoryContainer.innerHTML = categoryList
                    .map(c => `<button class="category-pill${currentCategory===c?' active':''}" data-category="${sanitize(c)}">${sanitize(c)}</button>`)
                    .join('');
            }

            renderProducts();
        } catch (err) {
            console.error('Fetch error:', err.message);
            mainContainer.innerHTML = '<div class="loading">Failed to load products.</div>';
        }
    }

    // ─── Card builder ────────────────────────────────────────────────────
    function createProductCard(product) {
        const div = document.createElement('div');
        div.className = 'pin-card';
        div.id = `product-${product.id}`;

        const desc = product.description || '';
        let descHtml = '';
        if (desc) {
            if (desc.length > 80) {
                const short = sanitize(desc.substring(0, 80).trim() + '…');
                const full  = sanitize(desc);
                descHtml = `<p class="product-desc" style="font-size:13px;color:var(--text-secondary);margin:6px 0 0;line-height:1.45;" data-full="${full}" data-short="${short}">
                    <span class="desc-text">${short}</span>
                    <button type="button" class="view-more-btn" style="background:none;border:none;color:var(--accent-color);font-size:12px;cursor:pointer;padding:0;font-weight:600;margin-left:3px;">more</button>
                </p>`;
            } else {
                descHtml = `<p style="font-size:13px;color:var(--text-secondary);margin:6px 0 0;line-height:1.45;">${sanitize(desc)}</p>`;
            }
        }

        // FIX: rel="noopener noreferrer" added to all target="_blank" links
        div.innerHTML = `
            <div class="pin-image-wrapper">
                <img src="${sanitize(product.image_url)}" alt="${sanitize(product.title)}" class="pin-image" loading="lazy">
                <div class="pin-overlay">
                    <a href="${sanitize(product.affiliate_link)}" target="_blank" rel="noopener noreferrer" class="btn primary" style="width:80%;text-align:center;">View Deal</a>
                </div>
            </div>
            <div class="pin-info">
                <div style="margin-bottom:6px; margin-left:-8px;">
                    <span class="product-category-badge badge-pill badge-gray" data-category="${sanitize(product.category||'Uncategorized')}" style="cursor:pointer;">${sanitize(product.category||'Uncategorized')}</span>
                </div>
                <h3 class="pin-title">${sanitize(product.title)}</h3>
                ${descHtml}
                ${product.price ? `<div style="margin-top:10px;font-weight:800;font-size:17px;color:var(--text-primary);">₹${product.price}</div>` : ''}
                <a href="${sanitize(product.affiliate_link)}" target="_blank" rel="noopener noreferrer" style="display:block;margin-top:${product.price ? '4px' : '10px'};font-size:13px;color:var(--accent-color);text-decoration:none;font-weight:600;">🔗 Shop Now</a>
            </div>`;

        return div;
    }

    // ─── Render ──────────────────────────────────────────────────────────
    function renderProducts() {
        mainContainer.innerHTML = '';

        let filtered = currentCategory === 'All'
            ? allProducts
            : allProducts.filter(p => p.category === currentCategory);

        if (currentSearchQuery) {
            const q = currentSearchQuery.toLowerCase();
            filtered = filtered.filter(p =>
                (p.title||'').toLowerCase().includes(q) || p.id.toLowerCase().includes(q)
            );
        }

        if (!filtered.length) {
            mainContainer.innerHTML = '<div class="loading">No products found.</div>';
            return;
        }

        // Sort grouped products together; Featured last
        filtered.sort((a, b) => {
            const sA = a.section || 'Featured', sB = b.section || 'Featured';
            if (sA === sB && sA !== 'Featured') return new Date(b.created_at) - new Date(a.created_at);
            if (sA === 'Featured') return 1;
            if (sB === 'Featured') return -1;
            return sA.localeCompare(sB);
        });

        const grid = document.createElement('div');
        grid.className = 'masonry-grid-container';
        grid.style.cssText = 'column-count:var(--masonry-columns,5);column-gap:20px;margin-bottom:40px;';
        mainContainer.appendChild(grid);
        filtered.forEach(p => grid.appendChild(createProductCard(p)));

        // Hash-scroll highlight
        if (window.location.hash?.startsWith('#product-')) {
            setTimeout(() => {
                const target = document.querySelector(window.location.hash);
                if (target) {
                    target.scrollIntoView({ behavior: 'smooth', block: 'center' });
                    target.style.transition = 'box-shadow 0.3s ease';
                    target.style.boxShadow  = '0 0 0 4px var(--accent-color)';
                    setTimeout(() => target.style.boxShadow = '', 2200);
                }
            }, 500);
        }

        // View More toggle
        grid.querySelectorAll('.view-more-btn').forEach(btn =>
            btn.addEventListener('click', (e) => {
                const p  = e.target.closest('.product-desc');
                const sp = p.querySelector('.desc-text');
                const expand = e.target.textContent === 'more';
                sp.textContent = expand ? p.dataset.full : p.dataset.short;
                e.target.textContent = expand ? 'less' : 'more';
            })
        );

        // Category badge click
        grid.querySelectorAll('.product-category-badge').forEach(badge =>
            badge.addEventListener('click', (e) => {
                const cat = e.currentTarget.dataset.category;
                if (cat && cat !== 'Uncategorized') {
                    const pill = document.querySelector(`.category-pill[data-category="${cat}"]`);
                    if (pill) { pill.click(); window.scrollTo({ top: 0, behavior: 'smooth' }); }
                }
            })
        );
    }

    // ─── Category filter ─────────────────────────────────────────────────
    if (categoryContainer) {
        categoryContainer.addEventListener('click', (e) => {
            if (!e.target.classList.contains('category-pill')) return;
            categoryContainer.querySelectorAll('.category-pill').forEach(b => b.classList.remove('active'));
            e.target.classList.add('active');
            currentCategory = e.target.dataset.category;
            const wm = document.getElementById('watermark-text');
            if (wm) wm.textContent = currentCategory === 'All' ? 'SHOP MORE. SAVE MORE. SMILE MORE.' : currentCategory.toUpperCase();
            renderProducts();
        });

        // Mouse-wheel horizontal scroll
        categoryContainer.addEventListener('wheel', (e) => {
            if (e.deltaY !== 0) { e.preventDefault(); categoryContainer.scrollBy({ left: e.deltaY < 0 ? -120 : 120, behavior: 'smooth' }); }
        }, { passive: false });
    }

    // FIX: debounced search — was re-rendering on every character
    if (searchInput) {
        searchInput.addEventListener('input', debounce((e) => {
            currentSearchQuery = e.target.value.trim();
            renderProducts();
        }, 200));
    }

    // ─── About modal ─────────────────────────────────────────────────────
    if (aboutBtn && aboutModal && closeModal) {
        aboutBtn.addEventListener('click', () => aboutModal.classList.add('active'));
        closeModal.addEventListener('click', () => aboutModal.classList.remove('active'));
        aboutModal.addEventListener('click', (e) => { if (e.target === aboutModal) aboutModal.classList.remove('active'); });
        // FIX: Escape key closes modal
        document.addEventListener('keydown', (e) => { if (e.key === 'Escape') aboutModal.classList.remove('active'); });
    }

    // ─── Floating category arrows ─────────────────────────────────────────
    function switchCategory(dir) {
        if (categoryList.length <= 1) return;
        let idx = categoryList.indexOf(currentCategory);
        if (idx === -1) idx = 0;
        idx = dir === 'next'
            ? (idx + 1) % categoryList.length
            : (idx - 1 + categoryList.length) % categoryList.length;
        const pill = categoryContainer?.querySelector(`.category-pill[data-category="${categoryList[idx]}"]`);
        if (pill) {
            pill.click();
            pill.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
        }
    }
    document.getElementById('prev-category')?.addEventListener('click', () => switchCategory('prev'));
    document.getElementById('next-category')?.addEventListener('click', () => switchCategory('next'));

    fetchProducts();
});
