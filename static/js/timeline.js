class TimelineView {
    constructor(containerId) {
        this.container = document.getElementById(containerId);
        this.members = [];
        this.scale = 30; // 像素/年，增大初始值
        this.offsetX = 0;
        this.offsetY = 0;
        this.isDragging = false;
        this.lastX = 0;
        this.lastY = 0;
        this.minYear = 1900;
        this.maxYear = 2030;
        this.rowHeight = 45; // 每行高度
        this.padding = { top: 60, left: 100, right: 100, bottom: 40 };
        
        // 检测运行模式
        this.isDynamic = window.location.protocol === 'http:' || window.location.protocol === 'https:';
        console.log('时间轴运行模式:', this.isDynamic ? '动态' : '静态');
        
        this.init();
        this.loadData();
        this.setupEventListeners();
    }
    
    async loadData() {
        try {
            if (this.isDynamic) {
                // 动态模式：从 API 加载
                const res = await fetch('/api/members?per_page=1000');
                const data = await res.json();
                this.members = data.items;
            } else {
                // 静态模式：从全局变量加载
                console.log('静态模式加载时间轴数据');
                
                // 检查是否有嵌入的数据
                if (!window.STATIC_DATA || !window.STATIC_DATA.members) {
                    throw new Error('无法加载静态数据，请确保 data.js 文件已正确引入');
                }
                
                // 使用嵌入的数据
                this.members = window.STATIC_DATA.members || [];
                console.log('静态模式加载成员:', this.members.length);
            }
            
            // 计算年份范围
            this.calculateYearRange();
            
            // 渲染时间轴
            this.render();
            
            // 自动调整视图以显示所有内容
            setTimeout(() => {
                this.fitToContent();
            }, 100);
        } catch (error) {
            console.error('加载成员数据失败:', error);
        }
    }
    
    calculateYearRange() {
        let minYear = 9999;
        let maxYear = 0;
        
        this.members.forEach(m => {
            const birthYear = this.extractYear(m.birth_date);
            const deathYear = this.extractYear(m.death_date);
            
            if (birthYear) {
                minYear = Math.min(minYear, birthYear);
                maxYear = Math.max(maxYear, birthYear);
            }
            if (deathYear) {
                minYear = Math.min(minYear, deathYear);
                maxYear = Math.max(maxYear, deathYear);
            }
        });
        
        // 添加边距
        this.minYear = Math.floor((minYear - 20) / 10) * 10;
        this.maxYear = Math.ceil((maxYear + 20) / 10) * 10;
        
        // 更新年份范围显示
        document.getElementById('year-range').textContent = `${this.minYear} - ${this.maxYear}`;
    }
    
    extractYear(dateStr) {
        if (!dateStr) return null;
        const match = dateStr.match(/\d{4}/);
        return match ? parseInt(match[0]) : null;
    }
    
    init() {
        // 创建画布
        this.canvas = document.createElement('div');
        this.canvas.style.position = 'relative';
        this.canvas.style.width = '100%';
        this.canvas.style.height = '100%';
        this.canvas.style.overflow = 'hidden';
        this.canvas.style.cursor = 'grab';
        this.canvas.style.backgroundColor = '#fafafa';
        this.container.appendChild(this.canvas);
        
        // 创建内容容器
        this.content = document.createElement('div');
        this.content.style.position = 'absolute';
        this.content.style.top = '0';
        this.content.style.left = '0';
        this.content.style.willChange = 'transform';
        this.content.style.transition = 'transform 0.1s';
        this.canvas.appendChild(this.content);
    }
    
    setupEventListeners() {
        // 拖拽平移
        this.canvas.addEventListener('mousedown', (e) => {
            if (e.target.closest('.timeline-member')) return; // 不干扰点击成员
            this.isDragging = true;
            this.lastX = e.clientX;
            this.lastY = e.clientY;
            this.canvas.style.cursor = 'grabbing';
            e.preventDefault();
        });
        
        window.addEventListener('mousemove', (e) => {
            if (!this.isDragging) return;
            
            const dx = e.clientX - this.lastX;
            const dy = e.clientY - this.lastY;
            
            this.offsetX += dx;
            this.offsetY += dy;
            
            this.updateTransform();
            
            this.lastX = e.clientX;
            this.lastY = e.clientY;
        });
        
        window.addEventListener('mouseup', () => {
            this.isDragging = false;
            this.canvas.style.cursor = 'grab';
        });
        
        // 滚轮缩放
        this.canvas.addEventListener('wheel', (e) => {
            e.preventDefault();
            
            const delta = e.deltaY > 0 ? 0.9 : 1.1;
            const newScale = this.scale * delta;
            
            if (newScale < 10 || newScale > 200) return;
            
            // 以鼠标位置为中心缩放
            const rect = this.canvas.getBoundingClientRect();
            const mouseX = e.clientX - rect.left;
            const mouseY = e.clientY - rect.top;
            
            const worldX = (mouseX - this.offsetX) / this.scale;
            const worldY = (mouseY - this.offsetY) / this.scale;
            
            this.scale = newScale;
            
            this.offsetX = mouseX - worldX * this.scale;
            this.offsetY = mouseY - worldY * this.scale;
            
            this.updateTransform();
            this.render();
        }, { passive: false });
        
        // 缩放按钮
        document.getElementById('zoom-in').addEventListener('click', () => {
            this.scale = Math.min(200, this.scale * 1.3);
            this.updateTransform();
            this.render();
        });
        
        document.getElementById('zoom-out').addEventListener('click', () => {
            this.scale = Math.max(10, this.scale / 1.3);
            this.updateTransform();
            this.render();
        });
        
        // 重置视图
        document.getElementById('reset-view').addEventListener('click', () => {
            this.fitToContent();
        });
        
        // 搜索
        document.getElementById('search-btn').addEventListener('click', () => {
            this.searchMember();
        });
        
        document.getElementById('search-input').addEventListener('keypress', (e) => {
            if (e.key === 'Enter') {
                this.searchMember();
            }
        });
    }
    
    fitToContent() {
        // 计算所有内容占据的范围
        let minX = Infinity, maxX = -Infinity;
        
        this.members.forEach(member => {
            const birthYear = this.extractYear(member.birth_date);
            const deathYear = this.extractYear(member.death_date);
            
            if (birthYear) {
                const x = (birthYear - this.minYear) * this.scale;
                minX = Math.min(minX, x - 50);
                
                const endX = (deathYear || this.maxYear) - this.minYear * this.scale + 50;
                maxX = Math.max(maxX, endX);
            }
        });
        
        const totalWidth = (this.maxYear - this.minYear) * this.scale;
        minX = Math.min(minX, 0);
        maxX = Math.max(maxX, totalWidth);
        
        const totalHeight = this.members.length * this.rowHeight + this.padding.top + this.padding.bottom;
        
        // 计算合适的偏移量使内容居中
        const containerWidth = this.canvas.clientWidth;
        const containerHeight = this.canvas.clientHeight;
        
        this.offsetX = (containerWidth - (maxX - minX)) / 2 - minX;
        this.offsetY = this.padding.top;
        
        this.updateTransform();
    }
    
    updateTransform() {
        this.content.style.transform = `translate(${this.offsetX}px, ${this.offsetY}px)`;
    }
    
    searchMember() {
        const query = document.getElementById('search-input').value.toLowerCase().trim();
        if (!query) return;
        
        const member = this.members.find(m => m.name.toLowerCase().includes(query));
        if (member) {
            this.focusOnMember(member);
        } else {
            alert('未找到该成员');
        }
    }
    
    focusOnMember(member) {
        const birthYear = this.extractYear(member.birth_date) || this.minYear;
        const memberIndex = this.members.findIndex(m => m.id === member.id);
        
        // 计算成员位置
        const x = (birthYear - this.minYear) * this.scale;
        const y = memberIndex * this.rowHeight;
        
        // 调整视图使成员居中
        const containerWidth = this.canvas.clientWidth;
        const containerHeight = this.canvas.clientHeight;
        
        this.offsetX = containerWidth / 2 - x - 100; // 减去标签宽度的一半
        this.offsetY = containerHeight / 2 - y - this.rowHeight / 2;
        
        this.updateTransform();
        
        // 高亮成员
        const memberEl = document.querySelector(`[data-member-id="${member.id}"]`);
        if (memberEl) {
            memberEl.style.boxShadow = '0 0 0 3px #3b82f6, 0 4px 8px rgba(0,0,0,0.2)';
            memberEl.style.zIndex = '1000';
            setTimeout(() => {
                memberEl.style.boxShadow = '';
                memberEl.style.zIndex = '';
            }, 2000);
        }
    }
    
    render() {
        // 清空内容
        while (this.content.firstChild) {
            this.content.removeChild(this.content.firstChild);
        }
        
        // 计算内容总宽度和高度
        const totalWidth = (this.maxYear - this.minYear) * this.scale;
        const totalHeight = this.members.length * this.rowHeight + this.padding.top + this.padding.bottom;
        
        // 设置内容容器大小
        this.content.style.width = `${totalWidth + this.padding.left + this.padding.right}px`;
        this.content.style.height = `${totalHeight}px`;
        
        // 渲染网格背景
        this.renderGrid(totalWidth, totalHeight);
        
        // 渲染年份标记
        this.renderYearMarkers(totalHeight);
        
        // 渲染世代背景
        this.renderGenerationBands(totalHeight);
        
        // 渲染成员（按出生年份排序，确保较晚出生的在上层）
        const sortedMembers = [...this.members].sort((a, b) => {
            const yearA = this.extractYear(a.birth_date) || 0;
            const yearB = this.extractYear(b.birth_date) || 0;
            return yearB - yearA;
        });
        
        sortedMembers.forEach((member, sortedIndex) => {
            // 找到原始索引用于垂直位置（保持固定行）
            const originalIndex = this.members.findIndex(m => m.id === member.id);
            this.renderMember(member, originalIndex);
        });
        
        // 渲染行分隔线
        this.renderRowLines(totalWidth);
    }
    
    renderGrid(totalWidth, totalHeight) {
        const grid = document.createElement('div');
        grid.style.position = 'absolute';
        grid.style.top = '0';
        grid.style.left = `${this.padding.left}px`;
        grid.style.width = `${totalWidth}px`;
        grid.style.height = `${totalHeight}px`;
        grid.style.pointerEvents = 'none';
        grid.style.backgroundImage = `
            linear-gradient(to right, #e2e8f0 1px, transparent 1px),
            linear-gradient(to bottom, #e2e8f0 1px, transparent 1px)
        `;
        grid.style.backgroundSize = `${this.scale * 10}px ${this.rowHeight}px`;
        grid.style.opacity = '0.3';
        this.content.appendChild(grid);
    }
    
    renderRowLines(totalWidth) {
        for (let i = 0; i <= this.members.length; i++) {
            const line = document.createElement('div');
            line.style.position = 'absolute';
            line.style.left = `${this.padding.left}px`;
            line.style.top = `${this.padding.top + i * this.rowHeight}px`;
            line.style.width = `${totalWidth}px`;
            line.style.height = '1px';
            line.style.backgroundColor = '#e2e8f0';
            line.style.pointerEvents = 'none';
            this.content.appendChild(line);
        }
    }
    
    renderYearMarkers(totalHeight) {
        for (let year = this.minYear; year <= this.maxYear; year += 10) {
            const x = (year - this.minYear) * this.scale + this.padding.left;
            
            // 年份标签
            const label = document.createElement('div');
            label.style.position = 'absolute';
            label.style.left = `${x - 20}px`;
            label.style.top = `${this.padding.top - 25}px`;
            label.style.width = '40px';
            label.style.textAlign = 'center';
            label.style.fontSize = '11px';
            label.style.fontWeight = '600';
            label.style.color = '#64748b';
            label.style.backgroundColor = '#f8fafc';
            label.style.padding = '2px 4px';
            label.style.borderRadius = '4px';
            label.style.border = '1px solid #e2e8f0';
            label.style.boxShadow = '0 1px 2px rgba(0,0,0,0.05)';
            label.style.zIndex = '5';
            label.textContent = year;
            this.content.appendChild(label);
            
            // 年份垂直线
            const line = document.createElement('div');
            line.style.position = 'absolute';
            line.style.left = `${x}px`;
            line.style.top = `${this.padding.top - 5}px`;
            line.style.width = '1px';
            line.style.height = `${totalHeight - this.padding.top - this.padding.bottom + 10}px`;
            line.style.borderLeft = '1px dashed #94a3b8';
            line.style.pointerEvents = 'none';
            line.style.opacity = '0.5';
            this.content.appendChild(line);
        }
    }
    
    renderGenerationBands(totalHeight) {
        // 按世代分组
        const generationGroups = {};
        this.members.forEach(m => {
            if (!generationGroups[m.generation]) {
                generationGroups[m.generation] = [];
            }
            generationGroups[m.generation].push(m);
        });
        
        Object.entries(generationGroups).forEach(([gen, members]) => {
            if (members.length === 0) return;
            
            // 计算这一代的时间范围
            let minYear = 9999, maxYear = 0;
            members.forEach(m => {
                const birthYear = this.extractYear(m.birth_date);
                const deathYear = this.extractYear(m.death_date);
                if (birthYear) {
                    minYear = Math.min(minYear, birthYear);
                    maxYear = Math.max(maxYear, birthYear);
                }
                if (deathYear) {
                    maxYear = Math.max(maxYear, deathYear);
                }
            });
            
            if (minYear === 9999) return;
            
            // 添加边距
            minYear = Math.max(this.minYear, minYear - 5);
            maxYear = Math.min(this.maxYear, maxYear + 5);
            
            const x1 = (minYear - this.minYear) * this.scale + this.padding.left;
            const x2 = (maxYear - this.minYear) * this.scale + this.padding.left;
            
            // 世代背景带
            const band = document.createElement('div');
            band.style.position = 'absolute';
            band.style.left = `${x1}px`;
            band.style.top = `${this.padding.top}px`;
            band.style.width = `${x2 - x1}px`;
            band.style.height = `${totalHeight - this.padding.top - this.padding.bottom}px`;
            band.style.backgroundColor = `hsla(${(parseInt(gen) * 30) % 360}, 70%, 80%, 0.15)`;
            band.style.pointerEvents = 'none';
            band.style.zIndex = '1';
            this.content.appendChild(band);
            
            // 世代标签
            const label = document.createElement('div');
            label.style.position = 'absolute';
            label.style.left = `${x1 + 5}px`;
            label.style.top = `${this.padding.top + 5}px`;
            label.style.fontSize = '11px';
            label.style.fontWeight = 'bold';
            label.style.color = '#475569';
            label.style.backgroundColor = 'rgba(255,255,255,0.9)';
            label.style.padding = '2px 6px';
            label.style.borderRadius = '4px';
            label.style.border = '1px solid #cbd5e1';
            label.style.zIndex = '2';
            label.textContent = `第 ${gen} 世`;
            this.content.appendChild(label);
        });
    }
    
    renderMember(member, rowIndex) {
        const birthYear = this.extractYear(member.birth_date);
        const deathYear = this.extractYear(member.death_date);
        
        if (!birthYear) return; // 跳过没有生日的成员
        
        // 计算位置和宽度
        const startYear = birthYear;
        const endYear = deathYear || this.maxYear;
        
        const x = (startYear - this.minYear) * this.scale + this.padding.left;
        const width = Math.max(40, (endYear - startYear + 1) * this.scale);
        
        // 垂直位置：每行一个成员
        const y = this.padding.top + rowIndex * this.rowHeight + 4; // 4px 上边距
        
        const el = document.createElement('div');
        el.className = `timeline-member ${member.alive ? 'alive' : 'deceased'}`;
        el.style.position = 'absolute';
        el.style.left = `${x}px`;
        el.style.top = `${y}px`;
        el.style.width = `${width}px`;
        el.style.height = `${this.rowHeight - 8}px`; // 减去上下边距
        el.style.borderRadius = '4px';
        el.style.display = 'flex';
        el.style.alignItems = 'center';
        el.style.justifyContent = 'space-between';
        el.style.padding = '0 8px';
        el.style.fontSize = '11px';
        el.style.fontWeight = '500';
        el.style.boxShadow = '0 1px 3px rgba(0,0,0,0.1)';
        el.style.border = '1px solid';
        el.style.transition = 'all 0.2s';
        el.style.cursor = 'pointer';
        el.style.whiteSpace = 'nowrap';
        el.style.zIndex = '10';
        el.style.overflow = 'hidden';
        el.style.textOverflow = 'ellipsis';
        el.setAttribute('data-member-id', member.id);
        el.setAttribute('data-name', member.name);
        
        // 设置颜色
        if (member.alive) {
            el.style.backgroundColor = '#dcfce7';
            el.style.borderColor = '#86efac';
            el.style.color = '#166534';
        } else {
            el.style.backgroundColor = '#fee2e2';
            el.style.borderColor = '#fecaca';
            el.style.color = '#991b1b';
        }
        
        // 根据宽度决定显示内容
        if (width > 150) {
            el.innerHTML = `
                <span class="font-bold truncate" style="font-weight: 600; margin-right: 8px;">${member.name}</span>
                <span style="opacity: 0.7; font-size: 10px;">${birthYear} - ${deathYear || '至今'}</span>
            `;
        } else if (width > 80) {
            el.innerHTML = `
                <span class="font-bold truncate" style="font-weight: 600;">${member.name}</span>
                <span style="opacity: 0.7; font-size: 9px; margin-left: 4px;">${birthYear}</span>
            `;
        } else {
            el.style.justifyContent = 'center';
            el.style.writingMode = 'vertical-rl';
            el.style.textOrientation = 'upright';
            el.style.fontSize = '10px';
            el.style.padding = '4px 0';
            el.innerHTML = member.name;
        }
        
        // 点击跳转到生平页（静态模式跳转到静态生平页）
        el.addEventListener('click', (e) => {
            e.stopPropagation();
            if (this.isDynamic) {
                window.location.href = `/biography?id=${member.id}`;
            } else {
                window.location.href = `static_biography.html?id=${member.id}`;
            }
        });
        
        this.content.appendChild(el);
    }
}

// 初始化时间轴
document.addEventListener('DOMContentLoaded', () => {
    new TimelineView('timeline-container');
});