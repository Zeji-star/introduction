class PictureViewer {
    constructor() {
        this.viewer = null;
        this.currentPage = 1;
        this.totalPages = 1;
        this.sidebarCollapsed = false;
        this.currentVolume = null;
        this.volumes = []; // 存储所有册的信息
        this.currentRotation = 0; // 当前旋转角度
        this.detectionComplete = false; // 检测是否完成
        
        // 检测运行模式
        this.isDynamic = window.location.protocol === 'http:' || window.location.protocol === 'https:';
        console.log('图片查看器运行模式:', this.isDynamic ? '动态' : '静态');
        
        // 显示加载状态
        this.showLoading('正在扫描图片文件夹...');
        
        // 检测文件夹和图片
        this.detectVolumes().then(() => {
            this.detectionComplete = true;
            this.init();
        }).catch(error => {
            console.error('初始化失败:', error);
            this.showError('无法加载图片列表，请刷新页面重试');
        });
    }
    
    showLoading(message) {
        const container = document.getElementById('viewer-container');
        if (container) {
            container.innerHTML = `<div class="absolute inset-0 flex items-center justify-center"><div class="loading-spinner"></div><p class="ml-3 text-gray-600">${message}</p></div>`;
        }
    }
    
    showError(message) {
        const container = document.getElementById('viewer-container');
        if (container) {
            container.innerHTML = `<div class="absolute inset-0 flex items-center justify-center text-red-600">${message}</div>`;
        }
    }
    
    async detectVolumes() {
        try {
            // 根据运行模式获取基础路径
            const basePath = this.isDynamic ? '/static/images' : 'static/images';
            
            // 获取文件夹列表
            let folders = [];
            
            if (this.isDynamic) {
                // 动态模式下，调用API获取文件夹列表
                try {
                    const response = await fetch('/api/images/folders');
                    if (response.ok) {
                        folders = await response.json();
                        console.log('API返回的文件夹:', folders);
                    }
                } catch (e) {
                    console.warn('无法获取文件夹列表，使用静态检测');
                }
            }
            
            // 如果API没有返回数据，在静态模式下需要检测文件夹
            if (folders.length === 0) {
                folders = await this.detectFoldersStatic();
            }
            
            console.log('检测到的册文件夹:', folders);
            
            if (folders.length === 0) {
                console.warn('未检测到任何文件夹');
                this.showError('未找到任何图片文件夹');
                return;
            }
            
            // 为每个册检测图片数量（使用二分查找，减少请求）
            this.showLoading('正在检测图片数量...');
            
            for (const folder of folders) {
                const pageCount = await this.detectPageCountInFolder(folder);
                if (pageCount > 0) {
                    this.volumes.push({
                        name: folder,
                        displayName: folder,
                        path: folder,
                        pageCount: pageCount
                    });
                    console.log(`检测到册: ${folder}, 页数: ${pageCount}`);
                }
            }
            
            // 设置当前册为第一个
            if (this.volumes.length > 0) {
                this.currentVolume = this.volumes[0];
                this.totalPages = this.currentVolume.pageCount;
                console.log(`当前册: ${this.currentVolume.displayName}, 页数: ${this.totalPages}`);
            } else {
                this.showError('所选文件夹中没有图片');
            }
            
        } catch (error) {
            console.error('检测册失败:', error);
            this.showError('检测图片失败: ' + error.message);
        }
    }
    
    async detectFoldersStatic() {
        // 静态模式下，无法直接读取文件夹列表
        // 我们需要通过尝试访问 page-001.jpg 来检测文件夹是否存在
        
        // 常见的中英文文件夹名称
        const possibleFolders = [
            'genealogy', '族谱', '家谱',
            'volume1', 'volume2', 'volume3', 
            '册1', '册2', '册3', 
            '第1册', '第2册', '第3册',
            '卷一', '卷二', '卷三',
            'images', 'pics', 'photos'
        ];
        
        const basePath = this.isDynamic ? '/static/images' : 'static/images';
        const existingFolders = [];
        
        // 先尝试检测用户自定义的文件夹
        // 由于无法直接读取目录，我们只能通过尝试访问图片来判断
        // 这里我们使用一个更高效的方法：先尝试检测常见的中文文件夹名
        
        // 创建一个检测任务数组
        const detectionTasks = possibleFolders.map(async (folder) => {
            const testImage = `${basePath}/${folder}/page-001.jpg`;
            try {
                const exists = await this.checkImageExists(testImage, true); // 静默模式
                if (exists) {
                    existingFolders.push(folder);
                }
            } catch (e) {
                // 忽略错误
            }
        });
        
        // 并发检测，但限制并发数避免太多请求
        const concurrencyLimit = 3;
        for (let i = 0; i < detectionTasks.length; i += concurrencyLimit) {
            const batch = detectionTasks.slice(i, i + concurrencyLimit);
            await Promise.all(batch);
        }
        
        // 如果没有检测到任何文件夹，尝试通过URL模式检测
        // 用户可能把图片直接放在images根目录
        if (existingFolders.length === 0) {
            const rootTest = await this.checkImageExists(`${basePath}/page-001.jpg`, true);
            if (rootTest) {
                existingFolders.push(''); // 空字符串表示根目录
            }
        }
        
        return existingFolders;
    }
    
    async detectPageCountInFolder(folder) {
        const basePath = this.isDynamic ? '/static/images' : 'static/images';
        const folderPath = folder ? `/${folder}` : '';
        let maxPage = 0;
        
        // 使用二分查找法快速定位最大页码
        // 先快速跳跃检测
        let low = 1;
        let high = 1000; // 假设最大不超过1000页
        let found = 0;
        
        // 指数增长找到上界
        let step = 1;
        while (step <= 1000) {
            const pageStr = String(step).padStart(3, '0');
            const imgPath = `${basePath}${folderPath}/page-${pageStr}.jpg`;
            const exists = await this.checkImageExists(imgPath, true); // 静默模式
            if (exists) {
                found = step;
                step *= 2;
            } else {
                high = step;
                break;
            }
        }
        
        if (found === 0) {
            return 0; // 没有图片
        }
        
        // 二分查找精确最大值
        low = found;
        while (low <= high) {
            const mid = Math.floor((low + high) / 2);
            const pageStr = String(mid).padStart(3, '0');
            const imgPath = `${basePath}${folderPath}/page-${pageStr}.jpg`;
            const exists = await this.checkImageExists(imgPath, true);
            
            if (exists) {
                maxPage = mid;
                low = mid + 1;
            } else {
                high = mid - 1;
            }
        }
        
        return maxPage;
    }
    
    checkImageExists(url, silent = true) {
        return new Promise((resolve) => {
            const img = new Image();
            img.onload = () => resolve(true);
            img.onerror = () => {
                // 只在非静默模式下输出错误
                if (!silent) {
                    console.log(`图片不存在: ${url.split('?')[0]}`);
                }
                resolve(false);
            };
            // 添加时间戳避免缓存影响检测
            img.src = `${url}?t=${Date.now()}`;
        });
    }
    
    init() {
        if (!this.currentVolume) {
            this.showError('没有可用的图片文件夹');
            return;
        }
        
        console.log('初始化图片查看器，当前册:', this.currentVolume.displayName, '总页数:', this.totalPages);
        
        // 清空容器，准备初始化 OpenSeadragon
        const container = document.getElementById('viewer-container');
        if (container) {
            container.innerHTML = '';
        }
        
        // 更新UI
        this.updateUI();
        
        // 生成册选择下拉框
        this.generateVolumeSelect();
        
        // 生成缩略图列表
        this.generateThumbnailList();
        
        // 初始化 OpenSeadragon
        this.initViewer();
        
        // 设置事件监听
        this.setupEventListeners();
    }
    
    updateUI() {
        // 更新总页数显示
        const totalPagesEl = document.getElementById('total-pages');
        if (totalPagesEl) {
            totalPagesEl.textContent = this.totalPages || '0';
        }
        
        const pageInput = document.getElementById('page-input');
        if (pageInput) {
            pageInput.value = this.currentPage;
            pageInput.max = this.totalPages || 1;
            pageInput.min = 1;
            pageInput.disabled = this.totalPages === 0;
        }
        
        // 启用/禁用翻页按钮
        const firstPage = document.getElementById('first-page');
        const prevPage = document.getElementById('prev-page');
        const nextPage = document.getElementById('next-page');
        const lastPage = document.getElementById('last-page');
        
        const hasPages = this.totalPages > 0;
        [firstPage, prevPage, nextPage, lastPage].forEach(btn => {
            if (btn) {
                btn.disabled = !hasPages;
                btn.style.opacity = hasPages ? '1' : '0.5';
                btn.style.cursor = hasPages ? 'pointer' : 'not-allowed';
            }
        });
    }
    
    generateVolumeSelect() {
        const select = document.getElementById('volume-select');
        if (!select) return;
        
        select.innerHTML = '';
        this.volumes.forEach((volume, index) => {
            const option = document.createElement('option');
            option.value = index;
            option.textContent = volume.displayName;
            if (volume.name === this.currentVolume?.name) {
                option.selected = true;
            }
            select.appendChild(option);
        });
        
        // 如果没有册，显示提示
        if (this.volumes.length === 0) {
            const option = document.createElement('option');
            option.value = '';
            option.textContent = '无可用图片';
            option.disabled = true;
            select.appendChild(option);
        }
    }
    
// 在 initViewer 方法中添加
initViewer() {
    if (!window.OpenSeadragon) {
        console.error('OpenSeadragon 未定义');
        return;
    }
    
    try {
        // 获取图片路径
        const tileSource = this.getTileSource(this.currentPage);
        console.log('加载图片:', tileSource.url);
        
        // 初始化 OpenSeadragon
        this.viewer = window.OpenSeadragon({
            id: 'viewer-container',
            prefixUrl: 'https://cdn.jsdelivr.net/npm/openseadragon@5.0.1/build/openseadragon/images/',
            tileSources: tileSource,
            showNavigator: true,
            navigatorPosition: 'BOTTOM_RIGHT',
            navigatorSizeRatio: 0.15,
            zoomInButton: 'zoom-in',
            zoomOutButton: 'zoom-out',
            homeButton: 'home',
            fullPageButton: 'fullscreen',
            drawer: 'canvas',
            crossOriginPolicy: false,
            ajaxWithCredentials: false,
            backgroundColor: '#ffffff',
            imageLoaderLimit: 1,
            preserveViewport: true,
            animationTime: 0.3,
            zoomPerScroll: 1.2
        });
        
        console.log('OpenSeadragon 初始化成功');
        
        // 强制修复按钮样式
        setTimeout(() => {
            const buttons = document.querySelectorAll('.toolbar-btn, #go-page');
            buttons.forEach(btn => {
                if (btn) {
                    btn.style.cssText = 'width:40px; height:40px; border:1px solid #e4e4e7; border-radius:6px; background:white; display:flex; align-items:center; justify-content:center; cursor:pointer;';
                }
            });
            
            const goBtn = document.getElementById('go-page');
            if (goBtn) {
                goBtn.style.cssText = 'height:40px; padding:0 12px; border-radius:6px; border:1px solid #e4e4e7; background:white; font-size:14px; font-weight:500; color:#3f3f46; display:flex; align-items:center; justify-content:center; cursor:pointer;';
            }
            
            const pageInput = document.getElementById('page-input');
            if (pageInput) {
                pageInput.style.cssText = 'height:40px; width:96px; border-radius:6px; border:1px solid #e4e4e7; padding:0 8px; font-size:14px; outline:none; text-align:center;';
            }
        }, 100);
        
        // 监听加载错误
        this.viewer.addHandler('open-failed', (event) => {
            console.error('图片加载失败:', event.message);
            this.handleImageLoadError();
        });
        
        // 监听加载成功
        this.viewer.addHandler('open', () => {
            console.log('图片加载成功');
            this.currentRotation = 0;
        });
        
    } catch (error) {
        console.error('OpenSeadragon 初始化失败:', error);
    }
}
    
    handleImageLoadError() {
        // 图片加载失败时的处理
        console.warn('图片加载失败');
        const container = document.getElementById('viewer-container');
        if (container && container.children.length === 0) {
            container.innerHTML = '<div class="absolute inset-0 flex items-center justify-center text-gray-500">图片加载失败</div>';
        }
    }
    
    getImageUrl(page) {
        if (!this.currentVolume) return '';
        const basePath = this.isDynamic ? '/static/images' : 'static/images';
        const folderPath = this.currentVolume.path ? `/${this.currentVolume.path}` : '';
        return `${basePath}${folderPath}/page-${String(page).padStart(3, '0')}.jpg`;
    }
    
    getTileSource(page) {
        if (!this.currentVolume) return null;
        
        const basePath = this.isDynamic ? '/static/images' : 'static/images';
        const folderPath = this.currentVolume.path ? `/${this.currentVolume.path}` : '';
        const url = `${basePath}${folderPath}/page-${String(page).padStart(3, '0')}.jpg`;
        
        return {
            type: 'image',
            url: url,
            crossOriginPolicy: false,
            ajaxWithCredentials: false,
            cacheKey: `${this.currentVolume.path}-${page}`
        };
    }
    
    generateThumbnailList() {
        const list = document.getElementById('thumbnail-list');
        if (!list) return;
        
        list.innerHTML = '';
        
        if (this.totalPages === 0) {
            list.innerHTML = '<li class="text-center py-4 text-zinc-400">暂无图片</li>';
            return;
        }
        
        for (let i = 1; i <= this.totalPages; i++) {
            const item = document.createElement('li');
            item.className = `thumbnail-item ${i === this.currentPage ? 'active' : ''}`;
            item.textContent = `第 ${i} 页`;
            item.dataset.page = i;
            
            item.addEventListener('click', () => {
                this.goToPage(i);
            });
            
            list.appendChild(item);
        }
    }
    
    setupEventListeners() {
        // 侧边栏切换
        const toggleBtn = document.getElementById('toggle-sidebar');
        const toggleBtn2 = document.getElementById('toggle-sidebar-btn');
        const sidebar = document.getElementById('sidebar');
        const mainContent = document.getElementById('main-content');
        const sidebarIcon = document.getElementById('sidebar-icon');
        
        if (toggleBtn) {
            toggleBtn.addEventListener('click', () => this.toggleSidebar());
        }
        
        if (toggleBtn2) {
            toggleBtn2.addEventListener('click', () => this.toggleSidebar());
        }
        
        // 旋转按钮
        const rotateCcw = document.getElementById('rotate-ccw');
        const rotateCw = document.getElementById('rotate-cw');
        
        if (rotateCcw) {
            rotateCcw.addEventListener('click', () => {
                if (this.viewer) {
                    this.currentRotation = (this.currentRotation - 90) % 360;
                    this.viewer.viewport.setRotation(this.currentRotation);
                }
            });
        }
        
        if (rotateCw) {
            rotateCw.addEventListener('click', () => {
                if (this.viewer) {
                    this.currentRotation = (this.currentRotation + 90) % 360;
                    this.viewer.viewport.setRotation(this.currentRotation);
                }
            });
        }
        
        // 页码输入
        const pageInput = document.getElementById('page-input');
        if (pageInput) {
            pageInput.addEventListener('change', () => {
                if (this.totalPages === 0) return;
                const page = parseInt(pageInput.value);
                if (page >= 1 && page <= this.totalPages) {
                    this.goToPage(page);
                } else {
                    pageInput.value = this.currentPage;
                }
            });
        }
        
        // 翻页按钮
        const firstPage = document.getElementById('first-page');
        const prevPage = document.getElementById('prev-page');
        const nextPage = document.getElementById('next-page');
        const lastPage = document.getElementById('last-page');
        
        if (firstPage) {
            firstPage.addEventListener('click', () => {
                if (this.totalPages > 0) this.goToPage(1);
            });
        }
        
        if (prevPage) {
            prevPage.addEventListener('click', () => {
                if (this.currentPage > 1) {
                    this.goToPage(this.currentPage - 1);
                }
            });
        }
        
        if (nextPage) {
            nextPage.addEventListener('click', () => {
                if (this.currentPage < this.totalPages) {
                    this.goToPage(this.currentPage + 1);
                }
            });
        }
        
        if (lastPage) {
            lastPage.addEventListener('click', () => {
                if (this.totalPages > 0) this.goToPage(this.totalPages);
            });
        }
        
        // 册选择
        const volumeSelect = document.getElementById('volume-select');
        if (volumeSelect) {
            volumeSelect.addEventListener('change', (e) => {
                const index = parseInt(e.target.value);
                this.switchVolume(index);
            });
        }
        
        // 键盘快捷键
        document.addEventListener('keydown', (e) => {
            if (this.totalPages === 0) return;
            
            if (e.key === 'ArrowLeft') {
                e.preventDefault();
                if (this.currentPage > 1) {
                    this.goToPage(this.currentPage - 1);
                }
            } else if (e.key === 'ArrowRight') {
                e.preventDefault();
                if (this.currentPage < this.totalPages) {
                    this.goToPage(this.currentPage + 1);
                }
            }
            
            if (e.key === 'Escape' && document.fullscreenElement) {
                document.exitFullscreen();
            }
        });
        
        // 全屏变化监听
        document.addEventListener('fullscreenchange', () => {
            if (this.viewer) {
                setTimeout(() => this.viewer.viewport.resize(), 100);
            }
        });
    }
    
    switchVolume(index) {
        if (index >= 0 && index < this.volumes.length) {
            this.currentVolume = this.volumes[index];
            this.totalPages = this.currentVolume.pageCount;
            this.currentPage = Math.min(1, this.totalPages);
            this.currentRotation = 0;
            
            this.updateUI();
            this.generateThumbnailList();
            
            if (this.viewer) {
                if (this.totalPages > 0) {
                    const tileSource = this.getTileSource(this.currentPage);
                    this.viewer.open(tileSource);
                    this.viewer.viewport.setRotation(0);
                } else {
                    this.viewer.close();
                    const container = document.getElementById('viewer-container');
                    if (container) {
                        container.innerHTML = '<div class="absolute inset-0 flex items-center justify-center text-gray-500">该册暂无图片</div>';
                    }
                }
            }
        }
    }
    
    toggleSidebar() {
        const sidebar = document.getElementById('sidebar');
        const mainContent = document.getElementById('main-content');
        const sidebarIcon = document.getElementById('sidebar-icon');
        
        if (sidebar && mainContent && sidebarIcon) {
            this.sidebarCollapsed = !this.sidebarCollapsed;
            
            if (this.sidebarCollapsed) {
                sidebar.classList.add('collapsed');
                mainContent.classList.add('sidebar-collapsed');
                sidebarIcon.innerHTML = '<path d="m9 18 6-6-6-6"></path>';
            } else {
                sidebar.classList.remove('collapsed');
                mainContent.classList.remove('sidebar-collapsed');
                sidebarIcon.innerHTML = '<path d="m15 18-6-6 6-6"></path>';
            }
        }
    }
    
    goToPage(page) {
        if (page === this.currentPage || page < 1 || page > this.totalPages) return;
        
        console.log('切换到第', page, '页');
        this.currentPage = page;
        
        const pageInput = document.getElementById('page-input');
        if (pageInput) {
            pageInput.value = page;
        }
        
        const thumbnails = document.querySelectorAll('.thumbnail-item');
        thumbnails.forEach((item, index) => {
            if (index + 1 === page) {
                item.classList.add('active');
                item.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
            } else {
                item.classList.remove('active');
            }
        });
        
        if (this.viewer) {
            const tileSource = this.getTileSource(page);
            console.log('加载新图片:', tileSource.url);
            this.viewer.open(tileSource);
            if (this.currentRotation !== 0) {
                setTimeout(() => {
                    this.viewer.viewport.setRotation(this.currentRotation);
                }, 100);
            }
        }
    }
}

// 初始化
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => new PictureViewer());
} else {
    new PictureViewer();
}