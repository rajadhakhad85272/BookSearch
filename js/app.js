// 配置
const API_BASE_URL = '/api';

// 状态管理
const state = {
    authToken: localStorage.getItem('authToken'),
    currentUser: null,
    csrfToken: ''
};

// DOM元素缓存
const elements = {
    searchInput: document.getElementById('keyword'),
    searchBtn: document.getElementById('search'),
    resultsContainer: document.querySelector('.results-container'),
    resultsRow: document.getElementById('results-row'),
    pageFooter: document.getElementById('results-footer'),
    pageStatus: document.getElementById('page-status'),
    pageSpinner: document.getElementById('page-spinner'),
    pageAction: document.getElementById('page-action'),
    loadingSpinner: document.getElementById('loading-spinner')
};


// 模态框实例
let modals = {
    loginModal: null,
    registerModal: null,
    downloadModal: null,
    forgotPasswordModal: null,
    resetPasswordModal: null,
    announcementModal: null
};

// 验证码会话密钥
const sessionKeys = {
    login: '',
    register: '',
    download: '',
    forgotPassword: '',
    resetPassword: ''
};

// 工具函数
const utils = {
    validateEmail: (email) => {
        return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
    },
    
    showLoading: () => {
        elements.loadingSpinner.classList.add('show');
    },
    
    hideLoading: () => {
        elements.loadingSpinner.classList.remove('show');
    },
    
    showNotification: (title, message, type = 'success') => {
        const notification = document.createElement('div');
        notification.className = `notification ${type} p-3 bg-white rounded shadow`;
        notification.innerHTML = `
            <div class="d-flex align-items-center mb-2">
                <i class="fas fa-${type === 'success' ? 'check' : 'exclamation'}-circle ${type === 'success' ? 'text-success' : 'text-danger'} me-2"></i>
                <strong></strong>
                <button type="button" class="btn-close ms-auto" aria-label="关闭"></button>
            </div>
            <div class="notification-message"></div>
        `;
        notification.querySelector('strong').textContent = title;
        notification.querySelector('.notification-message').textContent = message;
        notification.querySelector('button').addEventListener('click', () => notification.remove());
        document.body.appendChild(notification);
        setTimeout(() => notification.classList.add('show'), 10);
        setTimeout(() => {
            notification.classList.remove('show');
            setTimeout(() => notification.remove(), 300);
        }, 5000);
    }
};

// API请求函数
const api = {
    async request(endpoint, options = {}) {
        const defaultOptions = {
            headers: {
                'Content-Type': 'application/json'
            }
        };
        
        if (state.authToken) {
            defaultOptions.headers.Authorization = `Bearer ${state.authToken}`;
        }
        
        if (state.csrfToken && !['GET', 'HEAD', 'OPTIONS', 'TRACE'].includes(options.method)) {
            defaultOptions.headers['X-CSRFToken'] = state.csrfToken;
        }
        
        try {
            const response = await fetch(`${API_BASE_URL}${endpoint}`, {
                ...defaultOptions,
                ...options
            });
            
            // 检查状态码，如果是401或403，表示授权失效
            if (response.status === 401) {
                // 返回一个错误对象，包含状态码
                return {
                    status: -1,
                    error: '登录状态已失效，请重新登录',
                    unauthorized: true,
                    statusCode: response.status
                };
            }
            
            if (!response.ok && (endpoint === '/search' || endpoint === '/search/more')) {
                const issue = await response.json().catch(() => ({}));
                return {
                    statusCode: response.status,
                    message: issue?.message || issue?.error || issue?.detail,
                    restart: issue?.restart === true
                };
            }
            return await response.json();
        } catch (error) {
            if (error.name !== 'AbortError') console.error('API请求失败:', error);
            throw error;
        }
    },
    
    async checkAuth() {
        const token = state.authToken;
        try {
            const res = await this.request('/check');
            
            // 检查是否授权失效
            if (res.unauthorized) {
                return { is_authenticated: false };
            }
            
            if (res.csrf_token && state.authToken === token) {
                state.csrfToken = res.csrf_token;
            }
            return res;
        } catch (error) {
            console.error('验证登录状态失败:', error);
            return { unavailable: true };
        }
    },
    
    async login(data) {
        return await this.request('/login', {
            method: 'POST',
            body: JSON.stringify(data)
        });
    },
    
    async register(data) {
        return await this.request('/register', {
            method: 'POST',
            body: JSON.stringify(data)
        });
    },
    
    async sendVerificationCode(data) {
        return await this.request('/send-verification-code', {
            method: 'POST',
            body: JSON.stringify(data)
        });
    },
    
    async search(keyword, signal) {
        return await this.request('/search', {
            method: 'POST',
            body: JSON.stringify({ keyword, paged: true }), signal
        });
    },
    
    async download(data) {
        return await this.request('/download', {
            method: 'POST',
            body: JSON.stringify(data)
        });
    },
    
    async getCaptcha(type = 'download') {
        return await this.request('/captcha');
    },
    
    async forgotPassword(data) {
        return await this.request('/send-password-reset-code', {
            method: 'POST',
            body: JSON.stringify(data)
        });
    },
    
    async verifyResetPassword(data) {
        return await this.request('/verify-password-reset-code', {
            method: 'POST',
            body: JSON.stringify(data)
        });
    },
    
    async resetPassword(data) {
        return await this.request('/reset-password', {
            method: 'POST',
            body: JSON.stringify(data)
        });
    }
};

// UI更新函数
const ui = {
    updateForLoggedInUser() {
        document.querySelector('.auth-buttons').classList.add('d-none');
        document.querySelector('.user-info').classList.remove('d-none');
        const user = state.currentUser;
        const name = user.username || user.email || '用户';
        document.querySelector('.user-avatar').textContent = name.charAt(0).toUpperCase();
        document.querySelector('.user-name').textContent = name;
        document.querySelector('.vip-badge').textContent = `VIP${user.vip_level ?? 0}`;
        const role = document.querySelector('.user-role');
        role.classList.toggle('d-none', typeof user.is_admin !== 'boolean');
        role.textContent = user.is_admin === true ? '管理员' : '普通用户';
        document.getElementById('adminLink').classList.toggle('d-none', user.is_admin !== true);
        this.updateQuotas();
    },
    
    updateForLoggedOutUser() {
        document.querySelector('.auth-buttons').classList.remove('d-none');
        document.querySelector('.user-info').classList.add('d-none');
        document.getElementById('adminLink').classList.add('d-none');
        this.setAccountQuotasOpen(false);
    },

    setAccountQuotasOpen(open) {
        const visible = Boolean(open && state.currentUser?.quota);
        document.getElementById('accountQuotas').hidden = !visible;
        document.getElementById('accountTrigger').setAttribute('aria-expanded', String(visible));
    },

    updateQuotas() {
        const user = state.currentUser;
        const quota = user?.quota;
        if (!quota) this.setAccountQuotasOpen(false);
        for (const kind of ['search', 'download']) {
            const value = document.getElementById(`${kind}Quota`);
            const pending = document.getElementById(`${kind}Pending`);
            const usage = quota?.[kind];
            value.textContent = !usage ? '暂不可用' : user.permissions?.[kind] === false ? '已暂停' :
                usage.limit === -1 ? '不限次数' : `剩余 ${usage.remaining} / ${usage.limit} 次`;
            pending.textContent = usage?.pending > 0 ? `处理中 ${usage.pending} 次` : '';
        }
    },
    
    renderSearchResults(books, finished) {
        elements.resultsContainer.classList.remove('d-none');
        document.querySelector('.search-container').classList.add('results-shown');
        
        if (!books.length) {
            if (!finished || elements.resultsRow.childElementCount) return;
            elements.resultsRow.innerHTML = `
                <div class="col-12 text-center py-5">
                    <h3 class="text-muted">没有找到相关书籍</h3>
                    <p class="text-muted">请尝试使用其他关键词搜索</p>
                </div>
            `;
            return;
        }
        
        const template = document.getElementById('bookCardTemplate');
        const cards = document.createDocumentFragment();
        for (const book of books) {
            const card = template.content.cloneNode(true);
            card.querySelector('.book-title').textContent = book.title;
            card.querySelector('[data-field="author"]').textContent = book.author || '未知作者';
            const metadata = {
                publisher: book.publisher, language: book.language, year: book.year,
                format: [book.edition, book.extension, book.filesizeString].filter(Boolean).join(' · ')
            };
            for (const [name, value] of Object.entries(metadata)) {
                const field = card.querySelector(`[data-field="${name}"]`);
                field.textContent = value || '';
                field.parentElement.hidden = !value;
            }
            const cover = card.querySelector('img');
            const fallback = '/img/default-cover.jpg';
            cover.alt = book.title;
            cover.src = /^\/api\/covers\/[a-zA-Z0-9_-]+$/.test(book.cover) ? book.cover : fallback;
            cover.addEventListener('error', () => { cover.src = fallback; }, { once: true });
            const button = card.querySelector('button');
            button.disabled = !book.unique_id;
            button.dataset.uniqueId = book.unique_id || '';
            button.addEventListener('click', () => app.showDownloadModal(book.unique_id));
            cards.appendChild(card);
        }
        elements.resultsRow.append(cards);
    }
};

// A cursor belongs to one search. Ignore responses and timers from older searches.
const searchPages = {
    current: null,

    reset() {
        if (this.current) {
            this.current.controller.abort();
            clearTimeout(this.current.timer);
        }
        this.current = null;
        elements.resultsRow.replaceChildren();
        elements.resultsContainer.classList.add('d-none');
        elements.pageFooter.hidden = true;
        utils.hideLoading();
    },

    start(keyword) {
        this.reset();
        this.current = {
            keyword, controller: new AbortController(), cursor: null,
            busy: true, timer: null, delay: 250, retry: false
        };
        return this.current;
    },

    status(message, action = '', loading = false) {
        elements.pageFooter.hidden = !(message || action);
        elements.pageSpinner.hidden = !loading;
        elements.pageStatus.textContent = message;
        elements.pageAction.textContent = action;
        elements.pageAction.hidden = !action;
    },

    accept(session, result) {
        // During a rolling deployment the previous API returns a complete array.
        const page = Array.isArray(result) ? { books: result, next_cursor: null } : result;
        if (!Array.isArray(page?.books) ||
            !(page.next_cursor === null || (typeof page.next_cursor === 'string' && page.next_cursor))) {
            throw new Error(typeof page?.message === 'string' ? page.message : '搜索暂时不可用');
        }
        session.cursor = page.next_cursor;
        session.busy = false;
        const hasBooks = page.books.length > 0 || elements.resultsRow.childElementCount > 0;
        ui.renderSearchResults(page.books, !session.cursor);
        if (!session.cursor) {
            this.status(hasBooks ? '已经到底了' : '');
            return;
        }
        if (!page.books.length) {
            this.status('正在加载更多书籍…', '', true);
            session.timer = setTimeout(() => {
                session.timer = null;
                if (this.current !== session) return;
                if (hasBooks) this.loadIfVisible();
                else this.loadMore();
            }, session.delay);
            session.delay = Math.min(session.delay * 2, hasBooks ? 4000 : 1200);
            return;
        }
        session.delay = 600;
        this.status('', '加载更多');
        // A short page may leave the footer in view without a new scroll event.
        requestAnimationFrame(() => this.loadIfVisible());
    },

    loadIfVisible() {
        const session = this.current;
        if (!session?.cursor || session.busy || session.timer || session.retry) return;
        const footer = elements.pageFooter.getBoundingClientRect();
        if (footer.top <= window.innerHeight && footer.bottom >= 0) this.loadMore();
    },

    async loadMore() {
        const session = this.current;
        if (!session?.cursor || session.busy || session.timer) return;
        session.busy = true;
        session.retry = false;
        this.status('正在加载更多书籍…', '', true);
        try {
            const result = await api.request('/search/more', {
                method: 'POST', body: JSON.stringify({ cursor: session.cursor }),
                signal: session.controller.signal
            });
            if (this.current !== session) return;
            if (result.unauthorized) {
                app.promptLogin();
            } else if (result.statusCode === 410 || result.restart || result.statusCode === 403) {
                session.cursor = null;
                session.busy = false;
                const message = result.message || (result.statusCode === 410 ? '本次搜索已过期' : '暂时无法继续搜索');
                this.status(message, result.statusCode === 403 ? '' : '重新搜索');
                app.refreshCurrentUser();
            } else {
                this.accept(session, result);
            }
        } catch (error) {
            if (this.current !== session) return;
            session.busy = false;
            session.retry = true;
            this.status('暂时无法加载更多书籍', '重试');
        }
    }
};

// 主应用逻辑
const app = {
    refreshVersion: 0,

    async refreshCurrentUser() {
        const token = state.authToken;
        if (!token) return;
        const version = ++this.refreshVersion;
        const res = await api.checkAuth();
        // 忽略已退出或切换账号后的旧响应，网络短暂不可用时保留当前登录。
        if (state.authToken !== token || version !== this.refreshVersion || res.unavailable) return;
        if (res.is_authenticated) {
            state.currentUser = {
                username: res.username,
                email: res.email,
                vip_level: res.vip_level,
                is_admin: res.is_admin,
                permissions: res.permissions,
                quota: res.quota
            };
            ui.updateForLoggedInUser();
        } else if (res.is_authenticated === false) {
            this.logout();
        }
    },

    async init() {
        console.log('应用初始化...');
        
        // 初始化模态框
        this.initModals();
        this.bindEvents();
        
        // 检查登录状态
        if (state.authToken) {
            await this.refreshCurrentUser();
        }
        
        // 显示公告弹窗
        this.showAnnouncementModal();
    },
    
    initModals() {
        // 确保在DOM加载完成后初始化模态框
        try {
            // 尝试使用 Bootstrap 5 Modal API
            if (typeof bootstrap !== 'undefined') {
                const loginModalEl = document.getElementById('loginModal');
                const registerModalEl = document.getElementById('registerModal');
                const downloadModalEl = document.getElementById('emailModal');
                const forgotPasswordModalEl = document.getElementById('forgotPasswordModal');
                const resetPasswordModalEl = document.getElementById('resetPasswordModal');
                const announcementModalEl = document.getElementById('announcementModal');
                
                if (loginModalEl) {
                    modals.loginModal = new bootstrap.Modal(loginModalEl);
                    console.log('登录模态框初始化成功 (Bootstrap 5)');
                }
                
                if (registerModalEl) {
                    modals.registerModal = new bootstrap.Modal(registerModalEl);
                    console.log('注册模态框初始化成功 (Bootstrap 5)');
                }
                
                if (downloadModalEl) {
                    modals.downloadModal = new bootstrap.Modal(downloadModalEl);
                    console.log('下载模态框初始化成功 (Bootstrap 5)');
                }
                
                if (forgotPasswordModalEl) {
                    modals.forgotPasswordModal = new bootstrap.Modal(forgotPasswordModalEl);
                    console.log('忘记密码模态框初始化成功 (Bootstrap 5)');
                }
                
                if (resetPasswordModalEl) {
                    modals.resetPasswordModal = new bootstrap.Modal(resetPasswordModalEl);
                    console.log('重置密码模态框初始化成功 (Bootstrap 5)');
                }
                
                if (announcementModalEl) {
                    modals.announcementModal = new bootstrap.Modal(announcementModalEl);
                    console.log('公告模态框初始化成功 (Bootstrap 5)');
                }
            } else if (typeof $ !== 'undefined' && typeof $.fn.modal !== 'undefined') {
                // 回退到 Bootstrap 4 (jQuery) 方式
                console.log('使用 jQuery 初始化模态框 (Bootstrap 4)');
                $('#loginModal').modal({show: false});
                $('#registerModal').modal({show: false});
                $('#emailModal').modal({show: false});
                $('#forgotPasswordModal').modal({show: false});
                $('#resetPasswordModal').modal({show: false});
                $('#announcementModal').modal({show: false});
                
                // 创建兼容的接口
                modals.loginModal = { 
                    show: () => $('#loginModal').modal('show'),
                    hide: () => $('#loginModal').modal('hide')
                };
                
                modals.registerModal = { 
                    show: () => $('#registerModal').modal('show'),
                    hide: () => $('#registerModal').modal('hide')
                };
                
                modals.downloadModal = { 
                    show: () => $('#emailModal').modal('show'),
                    hide: () => $('#emailModal').modal('hide')
                };
                
                modals.forgotPasswordModal = {
                    show: () => $('#forgotPasswordModal').modal('show'),
                    hide: () => $('#forgotPasswordModal').modal('hide')
                };
                
                modals.resetPasswordModal = {
                    show: () => $('#resetPasswordModal').modal('show'),
                    hide: () => $('#resetPasswordModal').modal('hide')
                };
                
                modals.announcementModal = {
                    show: () => $('#announcementModal').modal('show'),
                    hide: () => $('#announcementModal').modal('hide')
                };
            } else {
                console.warn('未能找到 Bootstrap Modal API，模态框可能无法正常工作');
            }
        } catch (error) {
            console.error('初始化模态框失败:', error);
        }
    },
    
    bindEvents() {
        // 账户悬停显示额度，同时支持键盘和触屏点击。
        const accountMenu = document.getElementById('accountMenu');
        const accountTrigger = document.getElementById('accountTrigger');
        accountMenu.addEventListener('pointerenter', (event) => {
            if (event.pointerType === 'mouse') ui.setAccountQuotasOpen(true);
        });
        accountMenu.addEventListener('pointerleave', (event) => {
            if (event.pointerType === 'mouse' && !accountMenu.querySelector(':focus-visible')) {
                ui.setAccountQuotasOpen(false);
            }
        });
        accountTrigger.addEventListener('click', () => {
            ui.setAccountQuotasOpen(accountTrigger.getAttribute('aria-expanded') !== 'true');
        });
        accountMenu.addEventListener('focusin', (event) => {
            if (event.target !== accountTrigger || accountTrigger.matches(':focus-visible')) {
                ui.setAccountQuotasOpen(true);
            }
        });
        accountMenu.addEventListener('focusout', (event) => {
            if (!accountMenu.contains(event.relatedTarget) && !accountMenu.matches(':hover')) {
                ui.setAccountQuotasOpen(false);
            }
        });
        document.addEventListener('keydown', (event) => {
            if (event.key === 'Escape' && accountTrigger.getAttribute('aria-expanded') === 'true') {
                if (accountMenu.contains(document.activeElement)) accountTrigger.focus();
                ui.setAccountQuotasOpen(false);
                event.preventDefault();
            }
        });
        document.addEventListener('click', (event) => {
            if (!accountMenu.contains(event.target)) ui.setAccountQuotasOpen(false);
        });
        document.getElementById('navbarNav').addEventListener('hide.bs.collapse', () => {
            ui.setAccountQuotasOpen(false);
        });

        if ('IntersectionObserver' in window) {
            const observer = new IntersectionObserver(([entry]) => {
                if (entry.isIntersecting) searchPages.loadIfVisible();
            });
            observer.observe(elements.pageFooter);
        } else {
            window.addEventListener('scroll', () => searchPages.loadIfVisible(), { passive: true });
            window.addEventListener('resize', () => searchPages.loadIfVisible());
        }
        elements.pageAction.addEventListener('click', () => {
            const session = searchPages.current;
            if (session?.cursor) {
                searchPages.loadMore();
            } else if (session) {
                elements.searchInput.value = session.keyword;
                this.handleSearch();
            }
        });
        // 搜索相关
        elements.searchBtn.addEventListener('click', () => this.handleSearch());
        elements.searchInput.addEventListener('keypress', (e) => {
            if (e.key === 'Enter') this.handleSearch();
        });
        
        // 登录相关
        document.getElementById('btnLogin').addEventListener('click', () => {
            this.refreshCaptcha('login').then(() => {
                if (modals.loginModal) {
                    modals.loginModal.show();
                } else {
                    $('#loginModal').modal('show');
                }
            });
        });
        document.getElementById('submitLogin').addEventListener('click', () => this.handleLogin());
        
        // 注册相关
        document.getElementById('btnRegister').addEventListener('click', () => {
            this.refreshCaptcha('register').then(() => {
                if (modals.registerModal) {
                    modals.registerModal.show();
                } else {
                    $('#registerModal').modal('show');
                }
            });
        });
        document.getElementById('submitRegister').addEventListener('click', () => this.handleRegister());
        document.getElementById('getVerificationCode').addEventListener('click', () => this.handleGetVerificationCode());
        
        // 忘记密码相关
        document.getElementById('forgotPasswordLink').addEventListener('click', (e) => {
            e.preventDefault();
            if (modals.loginModal) {
                modals.loginModal.hide();
            } else {
                $('#loginModal').modal('hide');
            }
            this.refreshCaptcha('forgotPassword').then(() => {
                if (modals.forgotPasswordModal) {
                    modals.forgotPasswordModal.show();
                } else {
                    $('#forgotPasswordModal').modal('show');
                }
            });
        });
        document.getElementById('submitForgotPassword').addEventListener('click', () => this.handleForgotPassword());
        
        // 验证码刷新
        document.getElementById('loginCaptchaImage').addEventListener('click', () => this.refreshCaptcha('login'));
        document.getElementById('registerCaptchaImage').addEventListener('click', () => this.refreshCaptcha('register'));
        document.getElementById('captchaImage').addEventListener('click', () => this.refreshCaptcha('download'));
        document.getElementById('forgotPasswordCaptchaImage').addEventListener('click', () => this.refreshCaptcha('forgotPassword'));
        document.getElementById('resetPasswordCaptchaImage').addEventListener('click', () => this.refreshCaptcha('resetPassword'));
        
        // 退出登录
        document.getElementById('btnLogout').addEventListener('click', () => this.logout());
        document.getElementById('refreshQuotas').addEventListener('click', async (event) => {
            const button = event.currentTarget;
            button.disabled = true;
            try { await this.refreshCurrentUser(); }
            finally { button.disabled = false; }
        });
        document.addEventListener('visibilitychange', () => {
            if (document.visibilityState === 'visible') this.refreshCurrentUser();
        });
        window.addEventListener('pageshow', (event) => {
            if (event.persisted) this.refreshCurrentUser();
        });
        
        // 下载确认
        document.getElementById('downloadBtn').addEventListener('click', () => this.handleDownload());
        document.getElementById('submitResetPassword').addEventListener('click', () => this.handleResetPassword());
    },
    
    async handleSearch() {
        if (!state.authToken) {
            utils.showNotification('提示', '请先登录后再搜索书籍', 'error');
            if (modals.loginModal) {
                modals.loginModal.show();
            } else {
                $('#loginModal').modal('show');
            }
            return;
        }
        
        const keyword = elements.searchInput.value.trim();
        if (!keyword) {
            utils.showNotification('错误', '请输入搜索关键词', 'error');
            return;
        }
        
        const previous = searchPages.current;
        if (previous?.keyword === keyword && previous.busy && !previous.cursor) return;
        const session = searchPages.start(keyword);
        utils.showLoading();
        try {
            const results = await api.search(keyword, session.controller.signal);
            if (searchPages.current !== session) return;
            if (results.unauthorized) {
                this.promptLogin();
                return;
            }
            searchPages.accept(session, results);
        } catch (error) {
            if (searchPages.current === session) {
                utils.showNotification('搜索未完成', error.message || '请稍后重试', 'error');
            }
        } finally {
            if (searchPages.current === session) {
                session.busy = false;
                utils.hideLoading();
                this.refreshCurrentUser();
            }
        }
    },

    promptLogin() {
        this.logout(false);
        utils.showNotification('登录已过期', '请重新登录后再搜索', 'error');
        document.getElementById('btnLogin').click();
    },

    async handleLogin() {
        const email = document.getElementById('loginEmail').value;
        const password = document.getElementById('loginPassword').value;
        const captchaCode = document.getElementById('loginCaptchaCode').value;
        const errorElement = document.getElementById('loginError');
        const submitBtn = document.getElementById('submitLogin');
        
        if (!email || !password || !captchaCode) {
            errorElement.textContent = '请填写所有字段';
            errorElement.classList.remove('d-none');
            return;
        }
        
        try {
            submitBtn.disabled = true;
            submitBtn.innerHTML = '<span class="spinner-border spinner-border-sm"></span> 登录中...';
            
            const res = await api.login({
                email,
                password,
                captcha_code: captchaCode,
                session_key: sessionKeys.login
            });
            
            if (res.status === 0) {
                state.authToken = res.token;
                state.currentUser = {
                    username: res.username,
                    email: res.email,
                    vip_level: res.vip_level
                };
                
                localStorage.setItem('authToken', res.token);
                if (modals.loginModal) {
                    modals.loginModal.hide();
                } else {
                    $('#loginModal').modal('hide');
                }
                
                document.getElementById('loginForm').reset();
                errorElement.classList.add('d-none');
                
                ui.updateForLoggedInUser();
                this.refreshCurrentUser();
                utils.showNotification('成功', '登录成功');
            } else {
                errorElement.textContent = res.message;
                errorElement.classList.remove('d-none');
                await this.refreshCaptcha('login');
            }
        } catch (error) {
            errorElement.textContent = '登录失败，请稍后重试';
            errorElement.classList.remove('d-none');
            await this.refreshCaptcha('login');
        } finally {
            submitBtn.disabled = false;
            submitBtn.textContent = '登录';
        }
    },
    
    async handleRegister() {
        const email = document.getElementById('registerEmail').value;
        const username = document.getElementById('registerUsername').value;
        const password = document.getElementById('registerPassword').value;
        const verificationCode = document.getElementById('registerVerificationCode').value;
        const captchaCode = document.getElementById('registerCaptchaCode').value;
        const errorElement = document.getElementById('registerError');
        const submitBtn = document.getElementById('submitRegister');
        
        if (!email || !username || !password || !verificationCode || !captchaCode) {
            errorElement.textContent = '请填写所有字段';
            errorElement.classList.remove('d-none');
            return;
        }
        
        try {
            submitBtn.disabled = true;
            submitBtn.innerHTML = '<span class="spinner-border spinner-border-sm"></span> 注册中...';
            
            const res = await api.register({
                email,
                username,
                password,
                verification_code: verificationCode,
                captcha_code: captchaCode,
                session_key: sessionKeys.register
            });
            
            if (res.status === 0) {
                state.authToken = res.token;
                state.currentUser = {
                    username: res.username,
                    email: res.email,
                    vip_level: res.vip_level
                };
                
                localStorage.setItem('authToken', res.token);
                if (modals.registerModal) {
                    modals.registerModal.hide();
                } else {
                    $('#registerModal').modal('hide');
                }
                
                document.getElementById('registerForm').reset();
                errorElement.classList.add('d-none');
                
                ui.updateForLoggedInUser();
                this.refreshCurrentUser();
                utils.showNotification('成功', '注册成功');
            } else {
                errorElement.textContent = res.message;
                errorElement.classList.remove('d-none');
                await this.refreshCaptcha('register');
            }
        } catch (error) {
            errorElement.textContent = '注册失败，请稍后重试';
            errorElement.classList.remove('d-none');
            await this.refreshCaptcha('register');
        } finally {
            submitBtn.disabled = false;
            submitBtn.textContent = '注册';
        }
    },
    
    async handleGetVerificationCode() {
        const email = document.getElementById('registerEmail').value;
        const captchaCode = document.getElementById('registerCaptchaCode').value;
        const errorElement = document.getElementById('registerError');
        const btn = document.getElementById('getVerificationCode');
        
        if (!email) {
            errorElement.textContent = '请先输入邮箱地址';
            errorElement.classList.remove('d-none');
            return;
        }
        
        if (!captchaCode) {
            errorElement.textContent = '请输入图形验证码';
            errorElement.classList.remove('d-none');
            return;
        }
        
        try {
            btn.disabled = true;
            btn.textContent = '发送中...';
            
            const res = await api.sendVerificationCode({
                email,
                captcha_code: captchaCode,
                session_key: sessionKeys.register
            });
            
            if (res.status === 0) {
                utils.showNotification('成功', res.message);
                
                let countdown = 60;
                const timer = setInterval(() => {
                    btn.textContent = `${countdown}秒后重试`;
                    countdown--;
                    if (countdown < 0) {
                        clearInterval(timer);
                        btn.disabled = false;
                        btn.textContent = '获取验证码';
                    }
                }, 1000);
            } else {
                errorElement.textContent = res.message;
                errorElement.classList.remove('d-none');
                btn.disabled = false;
                btn.textContent = '获取验证码';
                await this.refreshCaptcha('register');
            }
        } catch (error) {
            errorElement.textContent = '发送验证码失败，请稍后重试';
            errorElement.classList.remove('d-none');
            btn.disabled = false;
            btn.textContent = '获取验证码';
            await this.refreshCaptcha('register');
        }
    },
    
    logout(notify = true) {
        searchPages.reset();
        localStorage.removeItem('authToken');
        state.authToken = null;
        state.currentUser = null;
        state.csrfToken = '';
        ui.updateForLoggedOutUser();
        if (notify) utils.showNotification('提示', '您已成功退出登录');
    },
    
    async refreshCaptcha(type = 'download') {
        try {
            const res = await api.getCaptcha();
            
            // 检查是否授权失效（对于一些需要登录的验证码）
            if (res.unauthorized) {
                this.logout();
                utils.showNotification('登录已过期', '您的登录状态已失效，请重新登录', 'error');
                return null;
            }
            
            if (res.status === 0) {
                // 保存会话密钥
                sessionKeys[type] = res.session_key;
                
                // 更新验证码图片
                const captchaImageId = type === 'download' ? 'captchaImage' : 
                                      `${type}CaptchaImage`;
                const captchaImage = document.getElementById(captchaImageId);
                
                if (captchaImage) {
                    captchaImage.src = res.image;
                }
                
                return res;
            } else {
                utils.showNotification('错误', '获取验证码失败: ' + res.message, 'error');
                throw new Error(res.message);
            }
        } catch (error) {
            utils.showNotification('错误', '获取验证码失败', 'error');
            throw error;
        }
    },
    
    showDownloadModal(uniqueId) {
        if (!state.authToken) {
            utils.showNotification('提示', '请先登录后再下载书籍', 'error');
            this.refreshCaptcha('login').then(() => {
                if (modals.loginModal) {
                    modals.loginModal.show();
                } else {
                    $('#loginModal').modal('show');
                }
            });
            return;
        }
        
        document.getElementById('bookUniqueId').value = uniqueId;
        document.getElementById('captchaCode').value = '';
        
        this.refreshCaptcha('download').then(() => {
            try {
                // 尝试使用 Bootstrap 5 方式
                if (modals.downloadModal) {
                    modals.downloadModal.show();
                } else {
                    // 降级到 jQuery 方式
                    $('#emailModal').modal('show');
                }
            } catch (error) {
                console.error('显示模态框失败:', error);
                // 最后尝试直接修改样式
                const modal = document.getElementById('emailModal');
                if (modal) {
                    modal.style.display = 'block';
                    modal.classList.add('show');
                    document.body.classList.add('modal-open');
                }
            }
        }).catch(error => {
            console.error('刷新验证码失败:', error);
            utils.showNotification('错误', '获取验证码失败，请刷新页面重试', 'error');
        });
    },
    
    async handleDownload() {
        const captchaCode = document.getElementById('captchaCode').value;
        const uniqueId = document.getElementById('bookUniqueId').value;
        const downloadBtn = document.getElementById('downloadBtn');
        
        if (!captchaCode) {
            utils.showNotification('错误', '请输入验证码', 'error');
            return;
        }
        
        try {
            downloadBtn.disabled = true;
            downloadBtn.innerHTML = '<span class="spinner-border spinner-border-sm"></span> 处理中...';
            
            const res = await api.download({
                unique_id: uniqueId,
                captcha_code: captchaCode,
                session_key: sessionKeys.download
            });
            
            // 检查是否授权失效
            if (res.unauthorized) {
                this.logout();
                utils.showNotification('登录已过期', '您的登录状态已失效，请重新登录', 'error');
                
                if (modals.downloadModal) {
                    modals.downloadModal.hide();
                } else {
                    $('#emailModal').modal('hide');
                }
                
                setTimeout(() => {
                    if (modals.loginModal) {
                        modals.loginModal.show();
                    } else {
                        $('#loginModal').modal('show');
                    }
                }, 1000);
                
                return;
            }
            
            if (res.status === 0) {
                if (modals.downloadModal) {
                    modals.downloadModal.hide();
                } else {
                    $('#emailModal').modal('hide');
                }
                
                // 更新下载按钮状态
                const btn = document.querySelector(`[data-unique-id="${CSS.escape(uniqueId)}"]`);
                if (btn) {
                    btn.disabled = true;
                    btn.innerHTML = '<i class="fas fa-check"></i> 已提交';
                }
                
                utils.showNotification('已提交', res.error || '书籍正在处理中，完成后将以附件或下载链接发送至您的邮箱，请稍后查看收件箱或垃圾邮件。');
            } else {
                utils.showNotification('错误', res.error || '下载请求失败', 'error');
                await this.refreshCaptcha('download');
            }
        } catch (error) {
            utils.showNotification('错误', '下载请求失败', 'error');
            await this.refreshCaptcha('download');
        } finally {
            downloadBtn.disabled = false;
            downloadBtn.innerHTML = '确认下载';
            this.refreshCurrentUser();
        }
    },
    
    async handleForgotPassword() {
        const email = document.getElementById('forgotPasswordEmail').value;
        const captchaCode = document.getElementById('forgotPasswordCaptchaCode').value;
        const errorElement = document.getElementById('forgotPasswordError');
        const successElement = document.getElementById('forgotPasswordSuccess');
        const submitBtn = document.getElementById('submitForgotPassword');
        
        if (!email || !captchaCode) {
            errorElement.textContent = '请填写所有字段';
            errorElement.classList.remove('d-none');
            successElement.classList.add('d-none');
            return;
        }
        
        try {
            submitBtn.disabled = true;
            submitBtn.innerHTML = '<span class="spinner-border spinner-border-sm"></span> 发送中...';
            
            const res = await api.forgotPassword({
                email,
                captcha_code: captchaCode,
                session_key: sessionKeys.forgotPassword
            });
            
            if (res.status === 0) {
                errorElement.classList.add('d-none');
                successElement.textContent = '重置密码验证码已发送到您的邮箱，请查收';
                successElement.classList.remove('d-none');
                // 3秒后提示用户进入重置密码页面
                setTimeout(() => {
                    if (modals.forgotPasswordModal) {
                        modals.forgotPasswordModal.hide();
                    } else {
                        $('#forgotPasswordModal').modal('hide');
                    }
                    
                    // 弹出重置密码模态框
                    this.refreshCaptcha('resetPassword').then(() => {
                        // 设置当前要重置密码的邮箱
                        const resetForm = document.getElementById('resetPasswordForm');
                        if (resetForm) {
                            const emailInput = document.createElement('input');
                            emailInput.type = 'hidden';
                            emailInput.id = 'resetEmail';
                            emailInput.value = email;
                            resetForm.appendChild(emailInput);
                        }
                        
                        if (modals.resetPasswordModal) {
                            modals.resetPasswordModal.show();
                        } else {
                            $('#resetPasswordModal').modal('show');
                        }
                    });
                }, 2000);
            } else {
                errorElement.textContent = res.message;
                errorElement.classList.remove('d-none');
                successElement.classList.add('d-none');
                await this.refreshCaptcha('forgotPassword');
            }
        } catch (error) {
            errorElement.textContent = '发送重置验证码失败，请稍后重试';
            errorElement.classList.remove('d-none');
            successElement.classList.add('d-none');
            await this.refreshCaptcha('forgotPassword');
        } finally {
            submitBtn.disabled = false;
            submitBtn.textContent = '发送重置验证码';
        }
    },
    
    async handleResetPassword() {
        const email = document.getElementById('resetEmail')?.value;
        const password = document.getElementById('resetPassword').value;
        const passwordConfirm = document.getElementById('resetPasswordConfirm').value;
        const captchaCode = document.getElementById('resetPasswordCaptchaCode').value;
        const verificationCode = document.getElementById('resetVerificationCode').value;
        const errorElement = document.getElementById('resetPasswordError');
        const submitBtn = document.getElementById('submitResetPassword');
        
        if (!email || !password || !passwordConfirm || !verificationCode || !captchaCode) {
            errorElement.textContent = '请填写所有字段';
            errorElement.classList.remove('d-none');
            return;
        }
        
        if (password !== passwordConfirm) {
            errorElement.textContent = '两次输入的密码不一致';
            errorElement.classList.remove('d-none');
            return;
        }
        
        try {
            submitBtn.disabled = true;
            submitBtn.innerHTML = '<span class="spinner-border spinner-border-sm"></span> 重置中...';
            
            const res = await api.verifyResetPassword({
                email,
                verification_code: verificationCode,
                new_password: password,
                captcha_code: captchaCode,
                session_key: sessionKeys.resetPassword
            });
            
            if (res.status === 0) {
                utils.showNotification('成功', '密码重置成功，请使用新密码登录');
                
                if (modals.resetPasswordModal) {
                    modals.resetPasswordModal.hide();
                } else {
                    $('#resetPasswordModal').modal('hide');
                }
                
                // 清除所有表单
                document.getElementById('forgotPasswordForm')?.reset();
                document.getElementById('resetPasswordForm')?.reset();
                
                // 显示登录模态框
                setTimeout(() => {
                    this.refreshCaptcha('login').then(() => {
                        if (modals.loginModal) {
                            modals.loginModal.show();
                        } else {
                            $('#loginModal').modal('show');
                        }
                    });
                }, 1000);
            } else {
                errorElement.textContent = res.message;
                errorElement.classList.remove('d-none');
                await this.refreshCaptcha('resetPassword');
            }
        } catch (error) {
            errorElement.textContent = '重置密码失败，请稍后重试';
            errorElement.classList.remove('d-none');
            await this.refreshCaptcha('resetPassword');
        } finally {
            submitBtn.disabled = false;
            submitBtn.textContent = '重置密码';
        }
    },
    
    showAnnouncementModal() {
        // 检查用户是否选择不再显示公告
        const dontShowAnnouncement = localStorage.getItem('dontShowAnnouncement');
        if (dontShowAnnouncement === 'true') {
            return;
        }
        
        // 延迟显示公告，确保页面完全加载
        setTimeout(() => {
            if (modals.announcementModal) {
                modals.announcementModal.show();
            } else {
                $('#announcementModal').modal('show');
            }
        }, 500);
        
        // 绑定"不再显示"按钮事件
        const dontShowBtn = document.getElementById('dontShowAgain');
        if (dontShowBtn) {
            dontShowBtn.addEventListener('click', () => {
                localStorage.setItem('dontShowAnnouncement', 'true');
                if (modals.announcementModal) {
                    modals.announcementModal.hide();
                } else {
                    $('#announcementModal').modal('hide');
                }
            });
        }
    }
};

// 初始化应用
document.addEventListener('DOMContentLoaded', () => app.init()); 
