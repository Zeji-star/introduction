class FamilyTreeView {
    constructor(containerId) {
        this.container = document.getElementById(containerId);
        this.canvas = document.getElementById('tree-canvas');
        this.svg = document.getElementById('edge-svg');
        this.rulerCanvas = document.getElementById('ruler-canvas');
        this.ctx = this.rulerCanvas.getContext('2d');
        
        this.members = [];
        this.relationships = [];
        this.nodes = new Map();
        this.collapsedNodes = new Set();
        
        // 检测运行模式
        this.isDynamic = window.location.protocol === 'http:' || window.location.protocol === 'https:';
        console.log('运行模式:', this.isDynamic ? '动态' : '静态');
        
        // 设置初始缩放值为1
        this.scale = 1.0;
        this.offsetX = 80;
        this.offsetY = 50;
        this.isDragging = false;
        this.lastX = 0;
        this.lastY = 0;
        
        this.nodeWidth = 160;
        this.nodeHeight = 120;
        this.horizontalSpacing = 220;
        this.verticalSpacing = 200;
        
        this.selectedNode = null;
        this.highlightedAncestors = new Set();
        this.highlightedDescendants = new Set();
        
        this.maxGeneration = 0;
        this.generations = new Map();
        
        // 动画相关
        this.animationInterval = null;
        this.animationProgress = 0;
        this.animating = false;
        
        // 松柏绿渐变颜色
        this.gradientColors = [
            '#2d6a4f', // 最深绿（1-2世）
            '#40916c', // 2-3世
            '#52b788', // 3-4世
            '#74c69d', // 4-5世
            '#95d5b2', // 5-6世
            '#b7e4c7'  // 最浅绿（6世以上）
        ];
        
        this.init();
        this.loadData();
        this.setupEventListeners();
    }
    
    async loadData() {
        try {
            let membersData;
            
            if (this.isDynamic) {
                // 动态模式：从 API 加载
                const membersRes = await fetch('/api/members?per_page=1000');
                membersData = await membersRes.json();
                this.members = membersData.items;
            } else {
                // 静态模式：从全局变量加载
                console.log('静态模式加载数据');
                
                // 检查是否有嵌入的数据
                if (!window.STATIC_DATA || !window.STATIC_DATA.members) {
                    throw new Error('无法加载静态数据，请确保 data.js 文件已正确引入');
                }
                
                // 使用嵌入的数据
                this.members = window.STATIC_DATA.members || [];
                console.log('静态模式加载成员:', this.members.length);
            }
            
            console.log('加载的成员数据:', this.members);
            
            this.maxGeneration = Math.max(...this.members.map(m => m.generation));
            this.groupMembersByGeneration();
            await this.buildRelationships();
            
            this.calculateLayout();
            this.render();
            
            document.getElementById('member-count').textContent = `共 ${this.members.length} 位成员`;
            
            // 找到第一世始祖（世代为1的成员）
            const firstGenMembers = this.members.filter(m => m.generation === 1);
            if (firstGenMembers.length > 0) {
                // 如果有多个第一世成员，取第一个（通常是排行1的）
                const ancestor = firstGenMembers.sort((a, b) => 
                    (a.order_in_generation || 1) - (b.order_in_generation || 1)
                )[0];
                
                console.log('第一世始祖:', ancestor.name);
                
                // 延迟一点确保渲染完成
                setTimeout(() => {
                    this.focusOnMember(ancestor.id);
                }, 200);
            } else {
                // 如果没有第一世成员，就显示整体视图
                setTimeout(() => this.fitView(), 100);
            }
            
            // 启动动画
            this.startAnimation();
        } catch (error) {
            console.error('加载数据失败:', error);
            // 显示错误信息
            const memberCount = document.getElementById('member-count');
            if (memberCount) {
                memberCount.textContent = '加载失败';
            }
        }
    }
    
    groupMembersByGeneration() {
        this.generations.clear();
        this.members.forEach(member => {
            const gen = member.generation;
            if (!this.generations.has(gen)) {
                this.generations.set(gen, []);
            }
            this.generations.get(gen).push(member);
        });
        
        this.generations.forEach((members, gen) => {
            members.sort((a, b) => (a.order_in_generation || 999) - (b.order_in_generation || 999));
        });
    }
    
    async buildRelationships() {
        try {
            // 直接从成员数据中的father_name构建关系
            console.log('从成员数据构建关系...');
            
            // 清空之前的关系
            this.relationships = [];
            
            // 构建姓名到ID的映射
            const nameToId = new Map();
            this.members.forEach(m => nameToId.set(m.name, m.id));
            
            // 构建世代映射
            const memberGenMap = new Map();
            this.members.forEach(m => memberGenMap.set(m.id, m.generation));
            
            // 用于去重的Set
            const relationshipSet = new Set();
            
            // 根据father_name建立父子关系
            this.members.forEach(child => {
                if (child.father_name && child.father_name !== '-' && child.father_name !== '') {
                    const fatherId = nameToId.get(child.father_name);
                    if (fatherId) {
                        const father = this.members.find(m => m.id === fatherId);
                        if (father) {
                            console.log(`发现父子关系: ${father.name}(${father.generation}世) -> ${child.name}(${child.generation}世)`);
                            
                            // 验证世代关系：父亲的世代必须小于儿子的世代
                            if (father.generation < child.generation) {
                                const relKey = `${fatherId}-${child.id}`;
                                if (!relationshipSet.has(relKey)) {
                                    relationshipSet.add(relKey);
                                    this.relationships.push({
                                        parent: fatherId,
                                        child: child.id
                                    });
                                }
                            } else {
                                console.warn(`世代关系错误: ${father.name}(${father.generation}世) 不能是 ${child.name}(${child.generation}世) 的父亲`);
                            }
                        }
                    } else {
                        console.warn(`找不到父亲: ${child.father_name}（成员：${child.name}）`);
                    }
                }
            });
            
            // 打印最终的关系
            console.log('最终构建的关系数量:', this.relationships.length);
            console.log('关系详情:', this.relationships.map(r => {
                const parent = this.members.find(m => m.id === r.parent);
                const child = this.members.find(m => m.id === r.child);
                return {
                    父: parent?.name,
                    父世代: parent?.generation,
                    子: child?.name,
                    子世代: child?.generation
                };
            }));
            
        } catch (error) {
            console.error('构建关系失败:', error);
        }
    }
    
    // 获取所有可见成员
    getVisibleMembers() {
        const visible = new Set();
        
        const addVisible = (memberId) => {
            if (visible.has(memberId)) return;
            visible.add(memberId);
            
            if (!this.collapsedNodes.has(memberId)) {
                const children = this.relationships
                    .filter(r => r.parent === memberId)
                    .map(r => r.child);
                
                children.forEach(childId => addVisible(childId));
            }
        };
        
        // 从根节点开始（没有父亲的节点）
        const allChildIds = new Set(this.relationships.map(r => r.child));
        const rootIds = this.members
            .filter(m => !allChildIds.has(m.id))
            .map(m => m.id);
        
        console.log('根节点IDs:', rootIds);
        
        rootIds.forEach(rootId => addVisible(rootId));
        
        return visible;
    }
    
    calculateLayout() {
        const visibleIds = this.getVisibleMembers();
        const visibleMembers = this.members.filter(m => visibleIds.has(m.id));
        
        console.log('可见成员:', visibleMembers.map(m => m.name));
        
        // 按世代分组
        const visibleGens = new Map();
        visibleMembers.forEach(member => {
            const gen = member.generation;
            if (!visibleGens.has(gen)) {
                visibleGens.set(gen, []);
            }
            visibleGens.get(gen).push(member);
        });
        
        visibleGens.forEach((members, gen) => {
            members.sort((a, b) => (a.order_in_generation || 999) - (b.order_in_generation || 999));
        });
        
        const sortedGens = Array.from(visibleGens.keys()).sort((a, b) => a - b);
        
        // 分配y坐标（节点的中心Y坐标）
        visibleMembers.forEach(member => {
            const genIndex = sortedGens.indexOf(member.generation);
            // 设置节点的中心Y坐标
            member.y = genIndex * this.verticalSpacing + 50 + this.nodeHeight / 2;
        });
        
        // 构建父子关系映射（只考虑可见成员）
        const childrenMap = new Map();
        const parentMap = new Map();
        this.relationships.forEach(rel => {
            const parent = this.members.find(m => m.id === rel.parent);
            const child = this.members.find(m => m.id === rel.child);
            if (parent && child && visibleIds.has(parent.id) && visibleIds.has(child.id)) {
                if (!childrenMap.has(rel.parent)) {
                    childrenMap.set(rel.parent, []);
                }
                childrenMap.get(rel.parent).push(rel.child);
                parentMap.set(rel.child, rel.parent);
            }
        });
        
        // 对每个父节点的可见子节点按排行排序
        childrenMap.forEach((children, parentId) => {
            children.sort((a, b) => {
                const childA = this.members.find(m => m.id === a);
                const childB = this.members.find(m => m.id === b);
                return (childA?.order_in_generation || 999) - (childB?.order_in_generation || 999);
            });
        });
        
        // 找到根节点（没有父亲的可见节点）
        const allChildIds = new Set(Array.from(childrenMap.values()).flat());
        const rootIds = visibleMembers
            .filter(m => !allChildIds.has(m.id))
            .map(m => m.id);
        
        if (rootIds.length === 0) return;
        
        // 找到嫡长子链
        const findEldestLine = () => {
            const eldestLine = [];
            let currentId = rootIds.find(id => {
                const member = this.members.find(m => m.id === id);
                return member && member.order_in_generation === 1;
            }) || rootIds[0];
            
            while (currentId) {
                eldestLine.push(currentId);
                const children = childrenMap.get(currentId) || [];
                const eldestChild = children.find(childId => {
                    const child = this.members.find(m => m.id === childId);
                    return child && child.order_in_generation === 1;
                });
                currentId = eldestChild;
            }
            return eldestLine;
        };
        
        const eldestLine = findEldestLine();
        console.log('嫡长子链:', eldestLine.map(id => this.members.find(m => m.id === id)?.name));
        
        // 设置嫡长子链的X坐标为0
        eldestLine.forEach(id => {
            const member = this.members.find(m => m.id === id);
            if (member) member.x = 0;
        });
        
        // 构建后代映射（用于移动整个子树）
        const descendantsMap = new Map();
        const getDescendants = (nodeId) => {
            if (descendantsMap.has(nodeId)) return descendantsMap.get(nodeId);
            const descendants = new Set();
            const children = childrenMap.get(nodeId) || [];
            children.forEach(childId => {
                descendants.add(childId);
                getDescendants(childId).forEach(d => descendants.add(d));
            });
            descendantsMap.set(nodeId, descendants);
            return descendants;
        };
        visibleMembers.forEach(m => getDescendants(m.id));
        
        // 递归计算节点位置（自顶向下）
        // 首先确定每个节点的子树宽度（基于可见子节点）
        const subtreeWidths = new Map();
        const calculateSubtreeWidth = (nodeId) => {
            if (subtreeWidths.has(nodeId)) return subtreeWidths.get(nodeId);
            const children = childrenMap.get(nodeId) || [];
            if (children.length === 0) {
                subtreeWidths.set(nodeId, 0);
                return 0;
            }
            let totalWidth = 0;
            children.forEach(childId => {
                totalWidth += calculateSubtreeWidth(childId) + this.horizontalSpacing;
            });
            totalWidth -= this.horizontalSpacing; // 减去最后一个间隔
            subtreeWidths.set(nodeId, totalWidth);
            return totalWidth;
        };
        visibleMembers.forEach(m => calculateSubtreeWidth(m.id));
        
        // 递归分配节点位置
        const assignPositions = (nodeId, x) => {
            const node = this.members.find(m => m.id === nodeId);
            if (!node) return;
            node.x = x;
            const children = childrenMap.get(nodeId) || [];
            if (children.length === 0) return;
            
            // 计算子节点总宽度
            let totalChildrenWidth = 0;
            const childWidths = [];
            children.forEach(childId => {
                const w = subtreeWidths.get(childId) || 0;
                childWidths.push(w);
                totalChildrenWidth += w;
            });
            totalChildrenWidth += (children.length - 1) * this.horizontalSpacing;
            
            let childX = x - totalChildrenWidth / 2;
            children.forEach((childId, index) => {
                const childWidth = childWidths[index];
                assignPositions(childId, childX + childWidth / 2);
                childX += childWidth + this.horizontalSpacing;
            });
        };
        
        // 先处理非嫡长子根节点：将它们放在嫡长子右侧，按顺序排列
        const nonEldestRoots = rootIds.filter(id => !eldestLine.includes(id));
        let nextRootX = this.horizontalSpacing * 2;
        nonEldestRoots.forEach(rootId => {
            const rootNode = this.members.find(m => m.id === rootId);
            if (rootNode) {
                rootNode.x = nextRootX;
                assignPositions(rootId, rootNode.x);
                nextRootX += (subtreeWidths.get(rootId) || 0) + this.horizontalSpacing * 2;
            }
        });
        
        // 最后处理嫡长子链，从根开始递归分配
        const eldestRoot = rootIds.find(id => eldestLine.includes(id));
        if (eldestRoot) {
            assignPositions(eldestRoot, 0);
        }
        
        // 处理同世代节点重叠（不同父节点组之间）
        const minDistance = this.horizontalSpacing * 0.8;
        for (let gen of sortedGens) {
            const membersInGen = visibleGens.get(gen) || [];
            if (membersInGen.length <= 1) continue;
            
            membersInGen.sort((a, b) => a.x - b.x);
            
            for (let i = 1; i < membersInGen.length; i++) {
                const prev = membersInGen[i-1];
                const curr = membersInGen[i];
                const distance = curr.x - prev.x;
                if (distance < minDistance) {
                    const shift = minDistance - distance;
                    curr.x += shift;
                    const descendants = descendantsMap.get(curr.id) || new Set();
                    descendants.forEach(descId => {
                        const desc = this.members.find(m => m.id === descId);
                        if (desc && visibleIds.has(descId)) {
                            desc.x += shift;
                        }
                    });
                }
            }
        }
        
        // 从下往上调整父节点居中（可能因移动后代而破坏）
        for (let i = sortedGens.length - 1; i >= 0; i--) {
            const gen = sortedGens[i];
            const membersInGen = visibleGens.get(gen) || [];
            membersInGen.forEach(parent => {
                const children = childrenMap.get(parent.id) || [];
                if (children.length > 0) {
                    const childNodes = children.map(id => this.members.find(m => m.id === id)).filter(m => m && visibleIds.has(m.id));
                    if (childNodes.length > 0) {
                        const sumX = childNodes.reduce((s, c) => s + c.x, 0);
                        parent.x = sumX / childNodes.length;
                    }
                }
            });
        }
        
        // 整体居中，但保持嫡长子链在0位置
        const allX = visibleMembers.map(m => m.x);
        const minX = Math.min(...allX);
        const maxX = Math.max(...allX);
        const centerX = (minX + maxX) / 2;
        const shift = -centerX;
        visibleMembers.forEach(member => {
            member.x += shift;
        });
        
        // 确保嫡长子链回到0
        const eldestMember = this.members.find(m => m.id === eldestLine[0]);
        if (eldestMember && Math.abs(eldestMember.x) > 0.1) {
            const adjust = -eldestMember.x;
            visibleMembers.forEach(member => {
                member.x += adjust;
            });
        }
        
        console.log('布局完成:', visibleMembers.map(m => `${m.name}: (${m.x}, ${m.y})`));
        
        sortedGens.forEach(gen => {
            const members = visibleGens.get(gen);
            console.log(`第${gen}世:`, members.map(m => `${m.name}(${m.order_in_generation}):${m.x.toFixed(2)}`).join(', '));
        });
    }
    
    init() {
        this.canvas.style.position = 'relative';
        this.canvas.style.width = '100%';
        this.canvas.style.height = '100%';
        
        this.resizeRuler();
        window.addEventListener('resize', () => this.resizeRuler());
    }
    
    resizeRuler() {
        const containerHeight = this.container.clientHeight;
        this.rulerCanvas.width = 64;
        this.rulerCanvas.height = containerHeight;
        this.drawRuler();
    }
    
    drawRuler() {
        const ctx = this.ctx;
        const height = this.rulerCanvas.height;
        ctx.clearRect(0, 0, 64, height);
        
        const visibleIds = this.getVisibleMembers();
        const visibleMembers = this.members.filter(m => visibleIds.has(m.id));
        const gens = [...new Set(visibleMembers.map(m => m.generation))].sort((a, b) => a - b);
        
        // 水墨渐变背景
        const gradient = ctx.createLinearGradient(0, 0, 64, 0);
        gradient.addColorStop(0, '#e7e5e4');
        gradient.addColorStop(1, '#f5f5f4');
        ctx.fillStyle = gradient;
        ctx.fillRect(0, 0, 64, height);
        
        // 松柏纹理（竖向显示）
        ctx.save();
        ctx.globalAlpha = 0.1;
        ctx.font = '48px "Ma Shan Zheng", "KaiTi", serif';
        ctx.fillStyle = '#2d6a4f';
        
        // 竖向显示"松"和"柏"
        ctx.save();
        ctx.translate(25, height - 120);
        ctx.rotate(-Math.PI / 2);
        ctx.fillText('松', 0, 0);
        ctx.restore();
        
        ctx.save();
        ctx.translate(25, height - 60);
        ctx.rotate(-Math.PI / 2);
        ctx.fillText('柏', 0, 0);
        ctx.restore();
        
        ctx.restore();
        
        // 绘制世代标记
        gens.forEach(gen => {
            const membersInGen = visibleMembers.filter(m => m.generation === gen);
            if (membersInGen.length === 0) return;
            
            // 计算本世代节点的平均Y坐标（节点的中心Y坐标）
            const avgY = membersInGen.reduce((sum, m) => sum + m.y, 0) / membersInGen.length;
            
            // 转换为画布坐标（考虑缩放和偏移）
            const y = avgY * this.scale + this.offsetY;
            
            if (y >= 0 && y <= height) {
                ctx.save();
                
                // 松柏绿圆点（居中显示，与节点中心对齐）
                ctx.shadowColor = 'rgba(45, 106, 79, 0.3)';
                ctx.shadowBlur = 6;
                ctx.shadowOffsetX = 1;
                ctx.shadowOffsetY = 1;
                
                ctx.beginPath();
                ctx.fillStyle = '#2d6a4f';
                ctx.arc(32, y, 6, 0, Math.PI * 2);
                ctx.fill();
                
                // 世代数字（圆点上方）
                ctx.shadowBlur = 2;
                ctx.font = 'bold 14px "Ma Shan Zheng", "KaiTi", serif';
                ctx.fillStyle = '#1e3a2f';
                ctx.fillText(gen, 15, y - 20);
                ctx.font = '12px "Ma Shan Zheng", "KaiTi", serif';
                ctx.fillText('世', 38, y - 20);
                
                // 虚线连接线（从圆点向上和向下延伸）
                ctx.shadowBlur = 0;
                ctx.beginPath();
                ctx.strokeStyle = '#94a3b8';
                ctx.lineWidth = 1;
                ctx.setLineDash([3, 5]);
                ctx.moveTo(32, y - 35);
                ctx.lineTo(32, y + 35);
                ctx.stroke();
                
                ctx.restore();
            }
        });
    }
    
    setupEventListeners() {
        const container = document.getElementById('canvas-container');
        
        // 确保容器存在
        if (!container) {
            console.error('canvas-container not found');
            return;
        }
        
        // 鼠标拖拽事件
        container.addEventListener('mousedown', (e) => {
            // 如果点击的是节点或按钮，不启动拖拽
            if (e.target.closest('.family-node') || e.target.closest('.toggle-button')) {
                return;
            }
            this.isDragging = true;
            this.lastX = e.clientX;
            this.lastY = e.clientY;
            container.style.cursor = 'grabbing';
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
            e.preventDefault();
        });
        
        window.addEventListener('mouseup', () => {
            if (this.isDragging) {
                this.isDragging = false;
                container.style.cursor = 'grab';
            }
        });
        
        // 鼠标滚轮缩放 - 移除限制，实现无限缩放
        container.addEventListener('wheel', (e) => {
            // 阻止默认滚动行为
            e.preventDefault();
            e.stopPropagation();
            
            // 获取鼠标位置相对于容器
            const rect = container.getBoundingClientRect();
            const mouseX = e.clientX - rect.left;
            const mouseY = e.clientY - rect.top;
            
            // 计算缩放前的世界坐标
            const worldX = (mouseX - this.offsetX) / this.scale;
            const worldY = (mouseY - this.offsetY) / this.scale;
            
            // 计算新的缩放比例
            // e.deltaY > 0 表示向下滚动（缩小），e.deltaY < 0 表示向上滚动（放大）
            let delta;
            if (e.deltaY > 0) {
                delta = 0.9; // 向下滚动，缩小10%
                console.log('向下滚动 - 缩小');
            } else {
                delta = 1.1; // 向上滚动，放大10%
                console.log('向上滚动 - 放大');
            }
            
            const newScale = this.scale * delta;
            
            // 移除缩放限制，允许无限缩放
            // 只添加一个非常宽松的限制，防止缩放完全归零
            if (newScale < 0.001) {
                console.log('已达到最小缩放极限');
                return;
            }
            if (newScale > 100) {
                console.log('已达到最大缩放极限');
                return;
            }
            
            // 更新缩放
            this.scale = newScale;
            
            // 调整偏移量，使鼠标位置下的内容保持不变
            this.offsetX = mouseX - worldX * this.scale;
            this.offsetY = mouseY - worldY * this.scale;
            
            // 更新变换
            this.updateTransform();
            this.drawRuler();
            
            console.log('缩放:', this.scale.toFixed(4), '偏移:', this.offsetX.toFixed(2), this.offsetY.toFixed(2));
            
        }, { passive: false });
        
        // 按钮事件
        const zoomInBtn = document.getElementById('zoom-in');
        const zoomOutBtn = document.getElementById('zoom-out');
        const fitViewBtn = document.getElementById('fit-view');
        const searchBtn = document.getElementById('search-btn');
        const searchInput = document.getElementById('search-input');
        const exportBtn = document.getElementById('export-png');
        
        if (zoomInBtn) {
            zoomInBtn.addEventListener('click', () => {
                const newScale = this.scale * 1.2;
                // 移除上限限制
                if (newScale <= 100) {
                    this.scale = newScale;
                    this.updateTransform();
                    this.drawRuler();
                    console.log('按钮放大:', this.scale);
                }
            });
        }
        
        if (zoomOutBtn) {
            zoomOutBtn.addEventListener('click', () => {
                const newScale = this.scale / 1.2;
                // 移除下限限制
                if (newScale >= 0.001) {
                    this.scale = newScale;
                    this.updateTransform();
                    this.drawRuler();
                    console.log('按钮缩小:', this.scale);
                }
            });
        }
        
        if (fitViewBtn) {
            fitViewBtn.addEventListener('click', () => {
                this.fitView();
            });
        }
        
        if (searchBtn && searchInput) {
            searchBtn.addEventListener('click', () => {
                this.searchMember();
            });
            
            searchInput.addEventListener('keypress', (e) => {
                if (e.key === 'Enter') {
                    this.searchMember();
                }
            });
        }
        
        if (exportBtn) {
            exportBtn.addEventListener('click', () => {
                this.exportAsPNG();
            });
        }
        
        // 添加窗口失焦事件，防止拖拽卡住
        window.addEventListener('blur', () => {
            if (this.isDragging) {
                this.isDragging = false;
                container.style.cursor = 'grab';
            }
        });
        
        console.log('事件监听器设置完成');
    }
    
    fitView() {
        const visibleIds = this.getVisibleMembers();
        const visibleMembers = this.members.filter(m => visibleIds.has(m.id));
        
        if (visibleMembers.length === 0) return;
        
        // 找到所有可见节点的最小和最大坐标
        let minX = Infinity, maxX = -Infinity;
        let minY = Infinity, maxY = -Infinity;
        
        visibleMembers.forEach(member => {
            if (!isNaN(member.x)) {
                minX = Math.min(minX, member.x - this.nodeWidth / 2);
                maxX = Math.max(maxX, member.x + this.nodeWidth / 2);
            }
            minY = Math.min(minY, member.y - this.nodeHeight / 2);
            maxY = Math.max(maxY, member.y + this.nodeHeight / 2);
        });
        
        // 添加一些内边距
        const padding = 50;
        minX -= padding;
        maxX += padding;
        minY -= padding;
        maxY += padding;
        
        const containerWidth = this.container.clientWidth - 80; // 减去标尺宽度
        const containerHeight = this.container.clientHeight;
        
        const contentWidth = maxX - minX;
        const contentHeight = maxY - minY;
        
        // 计算合适的缩放比例
        const scaleX = containerWidth / contentWidth;
        const scaleY = containerHeight / contentHeight;
        
        // 正常缩放，限制最大为1.5，但允许更小的缩放
        this.scale = Math.min(scaleX, scaleY, 1.5);
        
        // 不限制最小缩放，让用户可以缩小到很小
        // this.scale = Math.max(0.3, this.scale); // 移除这行
        
        // 计算内容中心点
        const centerX = (minX + maxX) / 2;
        const centerY = (minY + maxY) / 2;
        
        // 计算容器中心点
        const containerCenterX = containerWidth / 2 + 40; // 加上标尺宽度的一半
        const containerCenterY = containerHeight / 2;
        
        // 设置偏移量，使内容中心对准容器中心
        this.offsetX = containerCenterX - centerX * this.scale;
        this.offsetY = containerCenterY - centerY * this.scale;
        
        console.log('fitView 缩放:', this.scale);
        console.log('第一世代中心X:', this.members.find(m => m.generation === 1)?.x);
        console.log('偏移量:', this.offsetX, this.offsetY);
        
        this.updateTransform();
        this.drawRuler();
    }
    
    // 新增方法：聚焦到指定成员
    focusOnMember(memberId) {
        const member = this.members.find(m => m.id === memberId);
        if (!member) return;
        
        const container = document.getElementById('canvas-container');
        const containerWidth = container.clientWidth - 80;
        const containerHeight = container.clientHeight;
        
        // 设置适当的缩放比例，让节点清晰可见
        this.scale = 1.0; // 使用1:1比例
        
        // 计算偏移量，使节点位于容器中心
        this.offsetX = containerWidth / 2 - member.x * this.scale;
        this.offsetY = containerHeight / 2 - member.y * this.scale;
        
        this.updateTransform();
        this.drawRuler();
        
        // 高亮显示节点
        this.selectNode(memberId);
        
        console.log('聚焦到成员:', member.name, '位置:', member.x, member.y);
    }
    
    // 展开到指定节点的路径
    expandPathToNode(nodeId) {
        // 找到从根到该节点的路径
        const path = [];
        let currentId = nodeId;
        
        // 向上查找所有父节点
        while (currentId) {
            path.unshift(currentId);
            const parentRel = this.relationships.find(r => r.child === currentId);
            currentId = parentRel ? parentRel.parent : null;
        }
        
        // 展开路径上的所有节点
        path.forEach(id => {
            if (this.collapsedNodes.has(id)) {
                this.collapsedNodes.delete(id);
            }
        });
        
        // 重新计算布局和渲染
        this.calculateLayout();
        this.render();
    }
    
    updateTransform() {
        this.canvas.style.transform = `translate(${this.offsetX}px, ${this.offsetY}px) scale(${this.scale})`;
        setTimeout(() => {
            this.renderEdges();
            this.drawRuler();
        }, 10);
    }
    
    render() {
        this.canvas.innerHTML = '';
        this.svg.innerHTML = '';
        this.nodes.clear();
        
        const visibleIds = this.getVisibleMembers();
        const visibleMembers = this.members.filter(m => visibleIds.has(m.id));
        
        visibleMembers.forEach(member => {
            this.renderNode(member);
        });
        
        setTimeout(() => {
            this.renderEdges();
        }, 50);
    }
    
    renderNode(member) {
        const node = document.createElement('div');
        node.className = 'family-node';
        
        const isMale = member.gender === '男';
        const borderColor = isMale ? '#3b82f6' : '#ec4899';
        
        // 已故样式处理
        if (!member.alive) {
            node.classList.add('deceased');
            // 降低饱和度
            node.style.backgroundColor = 'rgba(0, 0, 0, 0.02)';
        } else {
            node.style.backgroundColor = 'white';
        }
        
        node.style.borderColor = borderColor;
        node.style.left = `${member.x - this.nodeWidth / 2}px`;
        node.style.top = `${member.y - this.nodeHeight / 2}px`;
        node.style.width = `${this.nodeWidth}px`;
        node.setAttribute('data-id', member.id);
        node.setAttribute('data-generation', member.generation);
        
        // 顶部色带
        const topBar = document.createElement('div');
        topBar.className = 'node-top-bar';
        topBar.style.backgroundColor = borderColor;
        if (!member.alive) {
            topBar.style.opacity = '0.6';
        }
        node.appendChild(topBar);
        
        // 内容容器
        const content = document.createElement('div');
        content.className = 'flex flex-col items-center gap-1.5 mb-1 w-full px-4 py-3';
        
        // 姓名
        const nameDiv = document.createElement('div');
        nameDiv.className = 'font-semibold text-base text-center truncate w-full px-2';
        nameDiv.title = member.name;
        nameDiv.textContent = member.name;
        if (!member.alive) {
            nameDiv.style.color = '#64748b';
        }
        content.appendChild(nameDiv);
        
        // 配偶信息
        if (member.spouse && member.spouse.trim() !== '') {
            const spouseDiv = document.createElement('div');
            spouseDiv.className = 'spouse-info';
            spouseDiv.innerHTML = `
                <span class="spouse-label">配:</span>
                <span class="spouse-name" title="${member.spouse}">${member.spouse}</span>
            `;
            content.appendChild(spouseDiv);
        }
        
        // 世代和排行
        const genRankDiv = document.createElement('div');
        genRankDiv.className = 'gen-rank-container';
        
        const genBadge = document.createElement('span');
        genBadge.className = 'gen-badge';
        genBadge.textContent = `第${member.generation}世`;
        
        const rankBadge = document.createElement('span');
        rankBadge.className = 'rank-badge';
        rankBadge.textContent = `排行${member.order_in_generation || 1}`;
        
        genRankDiv.appendChild(genBadge);
        genRankDiv.appendChild(rankBadge);
        content.appendChild(genRankDiv);
        
        // 性别和已故状态
        const statusDiv = document.createElement('div');
        statusDiv.className = 'flex flex-col items-center justify-center gap-1';
        
        const genderSpan = document.createElement('span');
        genderSpan.className = `gender-badge ${isMale ? 'male' : 'female'}`;
        genderSpan.textContent = member.gender;
        statusDiv.appendChild(genderSpan);
        
        // 已故状态独立一行
        if (!member.alive) {
            const deceasedSpan = document.createElement('span');
            deceasedSpan.className = 'deceased-badge';
            deceasedSpan.textContent = '已故';
            statusDiv.appendChild(deceasedSpan);
        }
        
        content.appendChild(statusDiv);
        node.appendChild(content);
        
        // 顶部连接点（始终显示）
        const topHandle = document.createElement('div');
        topHandle.className = 'handle handle-top';
        node.appendChild(topHandle);
        
        // 底部连接点 - 只有有子女时才显示
        const hasChildren = this.relationships.some(r => r.parent === member.id);
        if (hasChildren) {
            const bottomHandle = document.createElement('div');
            bottomHandle.className = 'handle handle-bottom';
            node.appendChild(bottomHandle);
        }
        
        // 展开/折叠按钮 - 仅当有直接子女时显示
        if (hasChildren) {
            const toggleBtn = document.createElement('button');
            toggleBtn.className = 'toggle-button';
            
            const isCollapsed = this.collapsedNodes.has(member.id);
            toggleBtn.classList.add(isCollapsed ? 'collapsed' : 'expanded');
            
            const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
            svg.setAttribute('width', '16');
            svg.setAttribute('height', '16');
            svg.setAttribute('viewBox', '0 0 24 24');
            svg.setAttribute('fill', 'none');
            svg.setAttribute('stroke', 'currentColor');
            svg.setAttribute('stroke-width', '2');
            
            const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
            if (isCollapsed) {
                path.setAttribute('d', 'm9 18 6-6-6-6'); // 向右箭头（折叠状态，点击展开）
            } else {
                path.setAttribute('d', 'm18 9-6 6-6-6'); // 向下箭头（展开状态，点击折叠）
            }
            
            svg.appendChild(path);
            toggleBtn.appendChild(svg);
            
            toggleBtn.addEventListener('click', (e) => {
                e.stopPropagation();
                this.toggleNode(member.id);
            });
            
            node.appendChild(toggleBtn);
        }
        
        node.addEventListener('click', (e) => {
            if (e.target.closest('.toggle-button')) return;
            this.selectNode(member.id);
        });
        
        this.canvas.appendChild(node);
        this.nodes.set(member.id, node);
    }
    
    renderEdges() {
        this.svg.innerHTML = '';
        
        const visibleIds = this.getVisibleMembers();
        
        const svgRect = this.svg.getBoundingClientRect();
        
        if (svgRect.width === 0 || svgRect.height === 0) {
            setTimeout(() => this.renderEdges(), 50);
            return;
        }
        
        // 存储路径信息用于动画
        this.edgePaths = [];
        
        // 只渲染有效的父子关系
        this.relationships.forEach(rel => {
            const parent = this.members.find(m => m.id === rel.parent);
            const child = this.members.find(m => m.id === rel.child);
            
            if (!parent || !child) return;
            if (!visibleIds.has(parent.id) || !visibleIds.has(child.id)) return;
            
            const parentNode = this.nodes.get(parent.id);
            const childNode = this.nodes.get(child.id);
            
            if (!parentNode || !childNode) return;
            
            const parentRect = parentNode.getBoundingClientRect();
            const childRect = childNode.getBoundingClientRect();
            
            const startX = parentRect.left + parentRect.width / 2 - svgRect.left;
            const startY = parentRect.bottom - svgRect.top;
            const endX = childRect.left + childRect.width / 2 - svgRect.left;
            const endY = childRect.top - svgRect.top;
            
            if (isNaN(startX) || isNaN(startY) || isNaN(endX) || isNaN(endY)) return;
            
            // 计算世代差用于渐变色
            const genDiff = child.generation - parent.generation;
            const colorIndex = Math.min(genDiff - 1, this.gradientColors.length - 1);
            
            const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
            
            const midY = (startY + endY) / 2;
            // 减小转弯半径，使连接线更平直
            const turnRadius = 4;
            
            let d;
            if (Math.abs(startX - endX) < 5) {
                d = `M ${startX} ${startY} L ${endX} ${endY}`;
            } else if (startX < endX) {
                d = `M ${startX} ${startY} 
                     L ${startX} ${midY - turnRadius} 
                     Q ${startX} ${midY}, ${startX + turnRadius} ${midY}
                     L ${endX - turnRadius} ${midY}
                     Q ${endX} ${midY}, ${endX} ${midY + turnRadius}
                     L ${endX} ${endY}`;
            } else {
                d = `M ${startX} ${startY} 
                     L ${startX} ${midY - turnRadius} 
                     Q ${startX} ${midY}, ${startX - turnRadius} ${midY}
                     L ${endX + turnRadius} ${midY}
                     Q ${endX} ${midY}, ${endX} ${midY + turnRadius}
                     L ${endX} ${endY}`;
            }
            
            path.setAttribute('d', d);
            path.classList.add('family-edge');
            
            // 减小连接线宽度到1.5px（原来的一半）
            const color = this.gradientColors[colorIndex] || this.gradientColors[this.gradientColors.length - 1];
            path.style.stroke = color;
            path.style.strokeWidth = '1.5px'; // 减小宽度
            path.style.fill = 'none';
            path.style.opacity = '0.8';
            path.style.strokeLinecap = 'round';
            path.style.strokeLinejoin = 'round';
            
            // 高亮样式
            if (this.highlightedAncestors.has(child.id)) {
                path.style.stroke = '#f59e0b';
                path.style.strokeWidth = '2px';
                path.style.opacity = '1';
            }
            if (this.highlightedDescendants.has(parent.id)) {
                path.style.stroke = '#10b981';
                path.style.strokeWidth = '2px';
                path.style.opacity = '1';
            }
            
            this.svg.appendChild(path);
            
            // 存储路径信息用于动画
            this.edgePaths.push({
                parentId: parent.id,
                childId: child.id,
                path: d,
                startX, startY, endX, endY
            });
        });
        
        console.log('连接线渲染完成，数量:', this.svg.children.length);
    }
    
    // 启动动画（单向滑动，自上而下）
    startAnimation() {
        if (this.animationInterval) {
            clearInterval(this.animationInterval);
        }
        
        this.animationProgress = 0;
        this.animating = true;
        
        this.animationInterval = setInterval(() => {
            if (!this.animating) return;
            
            // 单向滑动：进度从0到1，到达1后重置为0重新开始
            // 减慢速度：每帧增加0.5%进度
            this.animationProgress += 0.005;
            
            if (this.animationProgress >= 1) {
                this.animationProgress = 0; // 重置到起点，重新开始
            }
            
            this.renderAnimationBalls();
        }, 20); // 约50fps
    }
    
    // 渲染动画小球（只有多子节点才生成）
    renderAnimationBalls() {
        // 移除之前的小球
        const oldBalls = document.querySelectorAll('.animation-ball');
        oldBalls.forEach(ball => ball.remove());
        
        if (!this.edgePaths || this.edgePaths.length === 0) return;
        
        // 按父节点分组，并统计每个父节点的子节点数量
        const parentGroups = new Map();
        this.edgePaths.forEach(edge => {
            if (!parentGroups.has(edge.parentId)) {
                parentGroups.set(edge.parentId, []);
            }
            parentGroups.get(edge.parentId).push(edge);
        });
        
        // 只为有多个子节点的父节点创建小球
        parentGroups.forEach((edges, parentId) => {
            // 只有当子节点数量 > 1 时才生成小球
            if (edges.length <= 1) return;
            
            const parent = this.members.find(m => m.id === parentId);
            if (!parent) return;
            
            // 生成颜色（基于父节点，每个父节点的小球颜色一致）
            const hue = (parentId * 50) % 360;
            const color = `hsl(${hue}, 80%, 60%)`;
            
            edges.forEach((edge, index) => {
                const ball = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
                ball.classList.add('animation-ball');
                
                // 根据动画进度计算位置（单向：从起点到终点）
                const progress = this.animationProgress;
                
                // 创建临时路径获取点坐标
                const tempPath = document.createElementNS('http://www.w3.org/2000/svg', 'path');
                tempPath.setAttribute('d', edge.path);
                const length = tempPath.getTotalLength();
                const point = tempPath.getPointAtLength(progress * length);
                
                ball.setAttribute('cx', point.x);
                ball.setAttribute('cy', point.y);
                ball.setAttribute('r', '3'); // 减小小球直径到3px
                ball.setAttribute('fill', color);
                ball.setAttribute('filter', 'drop-shadow(0 0 2px rgba(0,0,0,0.3))');
                
                this.svg.appendChild(ball);
            });
        });
    }
    
    // 停止动画
    stopAnimation() {
        if (this.animationInterval) {
            clearInterval(this.animationInterval);
            this.animationInterval = null;
        }
        this.animating = false;
        
        // 移除所有小球
        const oldBalls = document.querySelectorAll('.animation-ball');
        oldBalls.forEach(ball => ball.remove());
    }
    
    toggleNode(nodeId) {
        if (this.collapsedNodes.has(nodeId)) {
            this.collapsedNodes.delete(nodeId);
        } else {
            this.collapsedNodes.add(nodeId);
        }
        
        this.calculateLayout();
        this.render();
        this.drawRuler();
    }
    
    selectNode(id) {
        if (this.selectedNode) {
            const prevNode = this.nodes.get(this.selectedNode);
            if (prevNode) prevNode.classList.remove('selected');
        }
        
        this.selectedNode = id;
        const node = this.nodes.get(id);
        if (node) node.classList.add('selected');
        
        this.highlightAncestorsAndDescendants(id);
    }
    
    highlightAncestorsAndDescendants(id) {
        this.highlightedAncestors.clear();
        this.highlightedDescendants.clear();
        
        this.nodes.forEach(node => {
            node.classList.remove('highlight-ancestor', 'highlight-descendant');
        });
        
        const findAncestors = (nodeId) => {
            this.relationships
                .filter(r => r.child === nodeId)
                .forEach(r => {
                    this.highlightedAncestors.add(r.parent);
                    findAncestors(r.parent);
                });
        };
        
        const findDescendants = (nodeId) => {
            this.relationships
                .filter(r => r.parent === nodeId)
                .forEach(r => {
                    this.highlightedDescendants.add(r.child);
                    findDescendants(r.child);
                });
        };
        
        findAncestors(id);
        findDescendants(id);
        
        this.highlightedAncestors.forEach(ancestorId => {
            const node = this.nodes.get(ancestorId);
            if (node) node.classList.add('highlight-ancestor');
        });
        
        this.highlightedDescendants.forEach(descendantId => {
            const node = this.nodes.get(descendantId);
            if (node) node.classList.add('highlight-descendant');
        });
        
        this.renderEdges();
    }
    
    searchMember() {
        const query = document.getElementById('search-input').value.toLowerCase().trim();
        if (!query) return;
        
        // 查找匹配的成员（支持模糊搜索）
        const matchedMembers = this.members.filter(m => 
            m.name.toLowerCase().includes(query)
        );
        
        if (matchedMembers.length === 0) {
            alert('未找到该成员');
            return;
        }
        
        // 取第一个匹配的成员
        const member = matchedMembers[0];
        
        // 如果有多个匹配，可以提示用户
        if (matchedMembers.length > 1) {
            console.log(`找到 ${matchedMembers.length} 个匹配成员，显示第一个:`, member.name);
        }
        
        // 展开到该节点的路径
        this.expandPathToNode(member.id);
        
        // 重新计算布局和渲染
        this.calculateLayout();
        this.render();
        
        // 延迟一点确保渲染完成，然后聚焦
        setTimeout(() => {
            this.focusOnMember(member.id);
        }, 100);
    }
    
    async exportAsPNG() {
        // 停止动画，确保导出时没有小球干扰
        this.stopAnimation();
        
        const ruler = document.getElementById('ruler-container');
        const controls = document.querySelectorAll('.absolute.z-20');
        
        // 临时移除动画小球
        const balls = document.querySelectorAll('.animation-ball');
        balls.forEach(ball => ball.style.display = 'none');
        
        // 确保所有节点完整显示
        const nodes = document.querySelectorAll('.family-node');
        nodes.forEach(node => {
            node.style.overflow = 'visible';
        });
        
        ruler.style.opacity = '0';
        controls.forEach(c => c.style.opacity = '0');
        
        try {
            // 使用更高的scale和更好的配置
            const canvas = await html2canvas(this.container, {
                scale: 3, // 提高分辨率
                backgroundColor: '#ffffff',
                allowTaint: false,
                useCORS: true,
                logging: false,
                windowWidth: this.container.scrollWidth,
                windowHeight: this.container.scrollHeight,
                onclone: (clonedDoc) => {
                    // 在克隆的文档中确保所有元素完整显示
                    const clonedNodes = clonedDoc.querySelectorAll('.family-node');
                    clonedNodes.forEach(node => {
                        node.style.overflow = 'visible';
                        node.style.transform = 'none';
                    });
                }
            });
            
            ruler.style.opacity = '1';
            controls.forEach(c => c.style.opacity = '1');
            
            // 恢复小球显示
            balls.forEach(ball => ball.style.display = '');
            
            const link = document.createElement('a');
            link.download = `族谱图_${new Date().toISOString().slice(0,10)}.png`;
            link.href = canvas.toDataURL('image/png');
            link.click();
        } catch (error) {
            console.error('导出失败:', error);
            alert('导出失败，请重试');
            
            ruler.style.opacity = '1';
            controls.forEach(c => c.style.opacity = '1');
            
            // 恢复小球显示
            balls.forEach(ball => ball.style.display = '');
        }
        
        // 重启动画
        this.startAnimation();
    }
}

// 初始化
document.addEventListener('DOMContentLoaded', () => {
    new FamilyTreeView('tree-container');
});