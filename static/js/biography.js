class BiographyBook {
    constructor() {
        this.members = [];
        this.currentPage = 0; // 0: 封面, 1: 简介, 2: 祖宗十八代, 3+: 成员页
        this.totalPages = 3;
        this.bookContainer = document.getElementById('book-pages');
        this.pageDots = document.getElementById('pageDots');
        this.pageInfo = document.getElementById('pageInfo');
        this.totalMembersSpan = document.getElementById('total-members-count');
        this.isFlipping = false;
        this.bookWrapper = document.querySelector('.relative.flex.items-center.justify-center.min-h-screen');
        this.searchDialog = null; // 搜索对话框元素
        this.bioContainer = document.getElementById('biography-container'); // 新增

        // 检测运行模式
        this.isDynamic = window.location.protocol === 'http:' || window.location.protocol === 'https:';
        console.log('生平册运行模式:', this.isDynamic ? '动态' : '静态');

        if (!this.bookContainer) {
            console.error('找不到book-pages容器');
            return;
        }

        // 清空容器，后续完全由JS生成页面
        this.bookContainer.innerHTML = '';
        this.bookContainer.style.transformStyle = 'preserve-3d';

        this.loadData();
        this.setupEventListeners();
    }

    async loadData() {
        try {
            if (this.isDynamic) {
                // 动态模式：从 API 加载
                const res = await fetch('/api/members?per_page=1000');
                if (!res.ok) throw new Error('加载成员数据失败');
                const data = await res.json();
                this.members = data.items.sort((a, b) => a.id - b.id);
            } else {
                // 静态模式：从全局变量加载
                console.log('静态模式加载生平册数据');
                
                // 检查是否有嵌入的数据
                if (!window.STATIC_DATA || !window.STATIC_DATA.members) {
                    throw new Error('无法加载静态数据，请确保 data.js 文件已正确引入');
                }
                
                // 使用嵌入的数据
                this.members = window.STATIC_DATA.members || [];
                console.log('静态模式加载成员:', this.members.length);
            }

            this.totalPages = 3 + this.members.length;

            // 先渲染页面，这样封面页内的 total-members-count 元素就存在了
            this.renderPages();

            // 更新封面上的成员数
            const totalSpan = document.getElementById('total-members-count');
            if (totalSpan) {
                totalSpan.textContent = this.members.length;
            }

            const urlParams = new URLSearchParams(window.location.search);
            const memberId = urlParams.get('id');
            if (memberId) {
                const index = this.members.findIndex(m => m.id == memberId);
                if (index !== -1) {
                    this.goToPageDirect(3 + index);
                }
            }

            this.updatePageDots();
            this.updatePageInfo();
            this.updateNavButtons();
        } catch (error) {
            console.error('加载成员数据失败:', error);
            const totalSpan = document.getElementById('total-members-count');
            if (totalSpan) totalSpan.textContent = '0';
        }
    }

    // 直接跳转到指定页面（无动画）
    goToPageDirect(pageNum) {
        if (pageNum < 0 || pageNum >= this.totalPages) return;
        
        const pages = Array.from(this.bookContainer.children);
        
        // 隐藏所有页面
        pages.forEach(page => {
            page.style.display = 'none';
            page.style.transform = 'rotateY(0deg)';
            page.style.zIndex = '1';
        });
        
        // 显示目标页
        const targetPage = pages.find(p => parseInt(p.getAttribute('data-page') || '0') === pageNum);
        if (targetPage) {
            targetPage.style.display = 'block';
            targetPage.style.zIndex = '2';
        }
        
        this.currentPage = pageNum;
        this.updatePageDots();
        this.updatePageInfo();
        this.updateNavButtons();
    }

    // 创建双面页：正面和背面（背面统一为白色空白）
    createPageContainer(pageNum, frontContent) {
        const page = document.createElement('div');
        page.className = 'book-page';
        page.setAttribute('data-page', pageNum);
        page.style.position = 'absolute';
        page.style.width = '100%';
        page.style.height = '100%';
        page.style.transformStyle = 'preserve-3d';
        page.style.transformOrigin = 'left center';
        page.style.transition = 'transform 0.6s cubic-bezier(0.4, 0, 0.2, 1)';
        page.style.backfaceVisibility = 'hidden';
        page.style.display = 'none';

        // 正面
        const front = document.createElement('div');
        front.className = 'page-front';
        front.style.position = 'absolute';
        front.style.width = '100%';
        front.style.height = '100%';
        front.style.backfaceVisibility = 'hidden';
        front.style.transform = 'rotateY(0deg)';
        front.innerHTML = frontContent;

        // 背面（纯白色）
        const back = document.createElement('div');
        back.className = 'page-back';
        back.style.position = 'absolute';
        back.style.width = '100%';
        back.style.height = '100%';
        back.style.backfaceVisibility = 'hidden';
        back.style.transform = 'rotateY(180deg)';
        back.style.backgroundColor = '#ffffff';

        page.appendChild(front);
        page.appendChild(back);
        return page;
    }

    // 封面页
    addCoverPage() {
        const coverContent = `
            <div class="w-full h-full bg-gradient-to-br from-amber-900 via-amber-800 to-amber-950 rounded-r-lg shadow-2xl flex flex-col items-center justify-center p-8 relative overflow-hidden">
                <div class="absolute inset-0 opacity-20" style="background-image: url(&quot;data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='100' height='100' viewBox='0 0 100 100'%3E%3Cg fill-rule='evenodd'%3E%3Cg fill='%23d4a574' fill-opacity='0.4'%3E%3Cpath opacity='.5' d='M96 95h4v1h-4v4h-1v-4h-9v4h-1v-4h-9v4h-1v-4h-9v4h-1v-4h-9v4h-1v-4h-9v4h-1v-4h-9v4h-1v-4h-9v4h-1v-4h-9v4h-1v-4H0v-1h15v-9H0v-1h15v-9H0v-1h15v-9H0v-1h15v-9H0v-1h15v-9H0v-1h15v-9H0v-1h15v-9H0v-1h15v-9H0v-1h15V0h1v15h9V0h1v15h9V0h1v15h9V0h1v15h9V0h1v15h9V0h1v15h9V0h1v15h9V0h1v15h9V0h1v15h4v1h-4v9h4v1h-4v9h4v1h-4v9h4v1h-4v9h4v1h-4v9h4v1h-4v9h4v1h-4v9h4v1h-4v9zm-1 0v-9h-9v9h9zm-10 0v-9h-9v9h9zm-10 0v-9h-9v9h9zm-10 0v-9h-9v9h9zm-10 0v-9h-9v9h9zm-10 0v-9h-9v9h9zm-10 0v-9h-9v9h9zm-10 0v-9h-9v9h9zm-9-10h9v-9h-9v9zm10 0h9v-9h-9v9zm10 0h9v-9h-9v9zm10 0h9v-9h-9v9zm10 0h9v-9h-9v9zm10 0h9v-9h-9v9zm10 0h9v-9h-9v9zm10 0h9v-9h-9v9zm9-10v-9h-9v9h9zm-10 0v-9h-9v9h9zm-10 0v-9h-9v9h9zm-10 0v-9h-9v9h9zm-10 0v-9h-9v9h9zm-10 0v-9h-9v9h9zm-10 0v-9h-9v9h9zm-10 0v-9h-9v9h9zm-9-10h9v-9h-9v9zm10 0h9v-9h-9v9zm10 0h9v-9h-9v9zm10 0h9v-9h-9v9zm10 0h9v-9h-9v9zm10 0h9v-9h-9v9zm10 0h9v-9h-9v9zm10 0h9v-9h-9v9zm9-10v-9h-9v9h9zm-10 0v-9h-9v9h9zm-10 0v-9h-9v9h9zm-10 0v-9h-9v9h9zm-10 0v-9h-9v9h9zm-10 0v-9h-9v9h9zm-10 0v-9h-9v9h9zm-10 0v-9h-9v9h9zm-9-10h9v-9h-9v9zm10 0h9v-9h-9v9zm10 0h9v-9h-9v9zm10 0h9v-9h-9v9zm10 0h9v-9h-9v9zm10 0h9v-9h-9v9zm10 0h9v-9h-9v9zm10 0h9v-9h-9v9zm9-10v-9h-9v9h9zm-10 0v-9h-9v9h9zm-10 0v-9h-9v9h9zm-10 0v-9h-9v9h9zm-10 0v-9h-9v9h9zm-10 0v-9h-9v9h9zm-10 0v-9h-9v9h9zm-10 0v-9h-9v9h9zm-9-10h9v-9h-9v9zm10 0h9v-9h-9v9zm10 0h9v-9h-9v9zm10 0h9v-9h-9v9zm10 0h9v-9h-9v9zm10 0h9v-9h-9v9zm10 0h9v-9h-9v9zm10 0h9v-9h-9v9z'/%3E%3Cpath d='M6 5V0H5v5H0v1h5v94h1V6h94V5H6z'/%3E%3C/g%3E%3C/g%3E%3C/svg%3E&quot;);"></div>
                <div class="absolute left-0 inset-y-0 w-6 bg-gradient-to-r from-amber-950/80 to-transparent"></div>
                <div class="relative z-10 text-center">
                    <div class="mb-8">
                        <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-book-open w-16 h-16 sm:w-24 sm:h-24 mx-auto text-amber-200/80"><path d="M12 7v14"></path><path d="M3 18a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h5a4 4 0 0 1 4 4 4 4 0 0 1 4-4h5a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1h-6a3 3 0 0 0-3 3 3 3 0 0 0-3-3z"></path></svg>
                    </div>
                    <h1 class="text-4xl sm:text-6xl font-serif font-bold text-amber-100 tracking-widest mb-6 drop-shadow-lg">王氏生平</h1>
                    <div class="h-px w-32 mx-auto bg-gradient-to-r from-transparent via-amber-300/60 to-transparent mb-6"></div>
                    <p class="text-amber-200/70 text-lg sm:text-xl font-serif tracking-wide">传承家族记忆 · 铭记先人功德</p>
                    <p class="text-amber-300/50 text-sm mt-8 font-serif">共收录 <span id="total-members-count">0</span> 位族人生平</p>
                </div>
                <div class="absolute bottom-8 inset-x-0 text-center">
                    <p class="text-amber-200/50 text-sm animate-pulse">点击右侧按钮开始阅读 →</p>
                </div>
            </div>
        `;
        const page = this.createPageContainer('0', coverContent);
        this.bookContainer.appendChild(page);
    }

    addIntroPage() {
        const frontContent = `
            <div class="p-6 sm:p-8 h-full overflow-y-auto bg-gradient-to-b from-amber-50 to-amber-100">
                <div class="max-w-2xl mx-auto">
                    <h2 class="text-2xl sm:text-3xl font-serif font-bold text-amber-900 mb-6 text-center border-b-2 border-amber-700/30 pb-4">三槐堂王氏简介</h2>
                    <div class="space-y-4 text-stone-700 leading-relaxed">
                        <p class="text-base sm:text-lg">北宋王言公之孙王祜公在朝中为官，家居开封（祖籍莘县），积荫德而手植三槐于庭，预言子孙必有为三公者。王祜公次子王旦公于宋真宗时期登上相位，从而实现预言。王旦公卒后葬于开封新里乡，并建王氏宗祠三槐堂于开封东门外。「三槐堂」望族由此而始，目前海内外王氏过亿人，三槐王氏三分占其一。</p>
                        <div class="my-8 border-t border-amber-700/20"></div>
                        <h3 class="text-xl font-serif font-bold text-amber-800 mb-4">伊山王氏28字辈</h3>
                        <p class="text-base">吹毛定律，周礼开宗，天下宗门数以万计，尤以龙门，琅琊为甚。孝友传家，号为天下第一望族，我灌云伊山王氏，世代相传为琅琊正派，世居苏州阊门，明初避张士诚之乱，沧公，嶅公，海公，弟兄三人迁徒于灌云县城伊山脚下，伊山因商朝宰相伊尹隐居于此而闻名，目前是灌云县4A級风景区，每天游人不断，因见伊山风景秀丽，就在伊山落地生根，开枝散叶，耕读诗书。</p>
                        <p class="text-base">沧海二公据传闻途中走散，是否回苏州阊门老家不详，有待考证。目前灌云伊山王氏是嶅公一支，一世祖嶅公，字海峰，取妻赵氏，因明朝当时规定，洪武赶散人员不得携带家谱和修谱，故目前伊山王氏至始祖嶅公上源无法查询，实为撼事。</p>
                        <p class="text-base">到清朝康熙年间八世祖鸣鹏主持下开始修谱，本族到九三年在发湖族长，永林副族长主持下进行第六修谱，转眼间又二十几年过，伊山王氏族人正在筹备第七次修谱。</p>
                        <p class="text-base">目前伊山王氏族人人口达数十万，遍布灌云城乡，尤以县城，王集镇，北岘较为集中，分散于长江两岸，港澳台等地，灌云大伊山人杰地灵，物华天宝。伊山王氏人才辈岀，数不胜数，灌云建国时县长，县委书记，沭阳县书记，北京朝阳区委书记，等等，都是伊山王氏。</p>
                        <p class="text-base font-bold mt-6">目前伊山王氏传至二十一世，目前家谱辈份用字是，十二世到三十九世：</p>
                        <div class="bg-amber-800/10 p-4 rounded-lg text-center font-serif text-lg border border-amber-800/20">
                            <p class="leading-relaxed">孙支长发占余庆，世泽丕承念远源，<br>显耀裕荣宜积德，永昌康乐善修仁。</p>
                        </div>
                    </div>
                </div>
            </div>
        `;
        const page = this.createPageContainer('1', frontContent);
        this.bookContainer.appendChild(page);
    }

    // 祖宗十八代页面
    addAncestryPage() {
        const frontContent = `
            <div class="w-full h-full bg-gradient-to-br from-[#f5f0e6] via-[#ebe4d4] to-[#f5f0e6] rounded-r-lg shadow-2xl relative overflow-hidden">
                <!-- 背景纹理和装饰保持不变 -->
                <div class="absolute inset-0 opacity-30" style="background-image: url(&quot;data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='100' height='100' viewBox='0 0 100 100'%3E%3Cpath d='M50 10 Q60 20 70 15 Q80 10 85 20 Q90 30 80 35 Q70 40 75 50 Q80 60 70 65 Q60 70 65 80 Q70 90 60 95 Q50 100 40 95 Q30 90 35 80 Q40 70 30 65 Q20 60 25 50 Q30 40 20 35 Q10 30 15 20 Q20 10 30 15 Q40 20 50 10' fill='none' stroke='%23d4c4a8' stroke-width='0.5' opacity='0.3'/%3E%3C/svg%3E&quot;); background-size: 200px 200px;"></div>
                
                <!-- 龙纹装饰 -->
                <svg class="absolute left-4 top-1/4 w-12 h-32 opacity-10" viewBox="0 0 100 200" fill="none">
                    <path d="M50 10 Q70 30 60 50 Q50 70 70 90 Q90 110 70 130 Q50 150 60 170 Q70 190 50 200" stroke="#8b6914" stroke-width="2" fill="none"/>
                    <circle cx="55" cy="25" r="3" fill="#8b6914"/>
                    <circle cx="65" cy="85" r="3" fill="#8b6914"/>
                    <circle cx="55" cy="145" r="3" fill="#8b6914"/>
                </svg>
                <svg class="absolute right-4 top-1/4 w-12 h-32 opacity-10 transform scale-x-[-1]" viewBox="0 0 100 200" fill="none">
                    <path d="M50 10 Q70 30 60 50 Q50 70 70 90 Q90 110 70 130 Q50 150 60 170 Q70 190 50 200" stroke="#8b6914" stroke-width="2" fill="none"/>
                    <circle cx="55" cy="25" r="3" fill="#8b6914"/>
                    <circle cx="65" cy="85" r="3" fill="#8b6914"/>
                    <circle cx="55" cy="145" r="3" fill="#8b6914"/>
                </svg>

                <!-- 装饰边框 -->
                <div class="absolute inset-3 border-2 border-[#c9b896] rounded-lg pointer-events-none"></div>
                <div class="absolute top-5 left-5 text-[#c9b896] text-lg">❧</div>
                <div class="absolute bottom-5 right-5 text-[#c9b896] text-lg rotate-180">❧</div>

                <!-- 标题区 -->
                <div class="text-center pt-8 pb-1">
                    <h2 class="text-2xl sm:text-3xl font-serif font-bold text-[#8b6914] tracking-widest" style="font-weight: 800; text-shadow: 2px 2px 4px rgba(0,0,0,0.1);">祖宗十八代</h2>
                    <p class="text-base sm:text-lg text-[#a08040] mt-2 tracking-wider" style="font-weight: 600;">五服 · 九族</p>
                </div>

                <!-- 横向分隔线 -->
                <div class="px-6 mb-6" id="separator-line">
                    <div class="h-px w-full bg-gradient-to-r from-transparent via-[#c9b896] to-transparent"></div>
                </div>

                <!-- 主要内容区 -->
                <div class="absolute left-0 right-0 flex flex-col items-center" style="top: 150px; bottom: 100px;">
                    <div class="flex flex-col items-center justify-center h-full space-y-1 max-w-4xl mx-auto">
                        
                        <!-- 超出五服（基础色） -->
                        <div class="flex justify-center w-full">
                            <div class="tag-medium tag-base" data-relation="九世祖">鼻祖</div>
                        </div>
                        <div class="flex justify-center w-full">
                            <div class="tag-medium tag-base" data-relation="八世祖">远祖</div>
                        </div>
                        <div class="flex justify-center w-full">
                            <div class="tag-medium tag-base" data-relation="七世祖">太祖</div>
                        </div>
                        <div class="flex justify-center w-full">
                            <div class="tag-medium tag-base" data-relation="六世祖">烈祖</div>
                        </div>
                        
                        <!-- 天祖（五服） -->
                        <div class="flex justify-center w-full">
                            <div class="tag-medium tag-out-fifth" data-service="出五服" data-relation="五世祖">天祖</div>
                        </div>
                        
                        <!-- 高祖行（四服） -->
                        <div class="flex justify-center items-center gap-1 w-full">
                            <div class="tag-medium tag-out-fifth" data-service="出五服" data-relation="旁系">叔伯高祖</div>
                            <div class="tag-medium tag-fourth" data-service="四服" data-relation="四世祖">高祖</div>
                            <div class="tag-medium tag-out-fifth" data-service="出五服" data-relation="旁系">高祖姑</div>
                        </div>
                        
                        <!-- 曾祖行（三服） -->
                        <div class="flex justify-center items-center gap-1 w-full">
                            <div class="tag-medium tag-out-fifth" data-service="出五服" data-relation="旁系">堂曾祖</div>
                            <div class="tag-medium tag-fourth" data-service="四服" data-relation="旁系">叔伯曾祖</div>
                            <div class="tag-medium tag-third" data-service="三服" data-relation="三世祖">曾祖</div>
                            <div class="tag-medium tag-fourth" data-service="四服" data-relation="旁系">曾祖姑</div>
                            <div class="tag-medium tag-out-fifth" data-service="出五服" data-relation="旁系">堂曾祖姑</div>
                        </div>
                        
                        <!-- 祖父行（二服） -->
                        <div class="flex justify-center items-center gap-1 w-full">
                            <div class="tag-medium tag-out-fifth" data-service="出五服" data-relation="旁系">从爷</div>
                            <div class="tag-medium tag-fourth" data-service="四服" data-relation="旁系">堂爷</div>
                            <div class="tag-medium tag-third" data-service="三服" data-relation="旁系">叔伯爷</div>
                            <div class="tag-medium tag-second" data-service="二服" data-relation="二世祖">祖父</div>
                            <div class="tag-medium tag-third" data-service="三服" data-relation="旁系">祖姑</div>
                            <div class="tag-medium tag-fourth" data-service="四服" data-relation="旁系">堂祖姑</div>
                            <div class="tag-medium tag-out-fifth" data-service="出五服" data-relation="旁系">从祖姑</div>
                        </div>
                        
                        <!-- 父亲行（一服） -->
                        <div class="flex justify-center items-center gap-1 w-full">
                            <div class="tag-medium tag-out-fifth" data-service="出五服" data-relation="旁系">族叔伯</div>
                            <div class="tag-medium tag-fourth" data-service="四服" data-relation="旁系">从叔伯</div>
                            <div class="tag-medium tag-third" data-service="三服" data-relation="旁系">堂叔伯</div>
                            <div class="tag-medium tag-second" data-service="二服" data-relation="旁系">叔伯</div>
                            <div class="tag-medium tag-first" data-service="一服" data-relation="一世祖">父亲</div>
                            <div class="tag-medium tag-second" data-service="二服" data-relation="旁系">姑姑</div>
                            <div class="tag-medium tag-third" data-service="三服" data-relation="旁系">堂姑</div>
                            <div class="tag-medium tag-fourth" data-service="四服" data-relation="旁系">从姑</div>
                            <div class="tag-medium tag-out-fifth" data-service="出五服" data-relation="旁系">族姑</div>
                        </div>
                        
                        <!-- 我这一行（自身特殊颜色） -->
                        <div class="flex justify-center items-center gap-1 w-full my-2">
                            <div class="tag-medium tag-fifth" data-service="五服" data-relation="旁系">族兄弟</div>
                            <div class="tag-medium tag-fourth" data-service="四服" data-relation="旁系">从兄弟</div>
                            <div class="tag-medium tag-third" data-service="三服" data-relation="旁系">堂兄弟</div>
                            <div class="tag-medium tag-second" data-service="二服" data-relation="旁系">兄弟</div>
                            <div class="tag-medium tag-self" data-service="一服" data-relation="自身">我</div>
                            <div class="tag-medium tag-second" data-service="二服" data-relation="旁系">姐妹</div>
                            <div class="tag-medium tag-third" data-service="三服" data-relation="旁系">堂姐妹</div>
                            <div class="tag-medium tag-fourth" data-service="四服" data-relation="旁系">从姐妹</div>
                            <div class="tag-medium tag-fifth" data-service="五服" data-relation="旁系">族姐妹</div>
                        </div>
                        
                        <!-- 儿女行（一服） -->
                        <div class="flex justify-center items-center gap-1 w-full">
                            <div class="tag-medium tag-out-fifth" data-service="出五服" data-relation="旁系">族侄</div>
                            <div class="tag-medium tag-fourth" data-service="四服" data-relation="旁系">从侄</div>
                            <div class="tag-medium tag-third" data-service="三服" data-relation="旁系">堂侄</div>
                            <div class="tag-medium tag-second" data-service="二服" data-relation="旁系">亲侄</div>
                            <div class="tag-medium tag-first" data-service="一服" data-relation="一世孙">儿女</div>
                            <div class="tag-medium tag-second" data-service="二服" data-relation="旁系">侄女</div>
                            <div class="tag-medium tag-third" data-service="三服" data-relation="旁系">堂侄女</div>
                            <div class="tag-medium tag-fourth" data-service="四服" data-relation="旁系">从侄女</div>
                            <div class="tag-medium tag-out-fifth" data-service="出五服" data-relation="旁系">族侄女</div>
                        </div>
                        
                        <!-- 孙子行（二服） -->
                        <div class="flex justify-center items-center gap-1 w-full">
                            <div class="tag-medium tag-out-fifth" data-service="出五服" data-relation="旁系">从孙</div>
                            <div class="tag-medium tag-fourth" data-service="四服" data-relation="旁系">堂孙</div>
                            <div class="tag-medium tag-third" data-service="三服" data-relation="旁系">叔伯孙</div>
                            <div class="tag-medium tag-second" data-service="二服" data-relation="二世孙">孙子</div>
                            <div class="tag-medium tag-third" data-service="三服" data-relation="旁系">叔伯孙女</div>
                            <div class="tag-medium tag-fourth" data-service="四服" data-relation="旁系">堂孙女</div>
                            <div class="tag-medium tag-out-fifth" data-service="出五服" data-relation="旁系">从孙女</div>
                        </div>
                        
                        <!-- 曾孙行（三服） -->
                        <div class="flex justify-center items-center gap-1 w-full">
                            <div class="tag-medium tag-out-fifth" data-service="出五服" data-relation="旁系">堂曾孙</div>
                            <div class="tag-medium tag-fourth" data-service="四服" data-relation="旁系">叔伯曾孙</div>
                            <div class="tag-medium tag-third" data-service="三服" data-relation="三世孙">曾孙</div>
                            <div class="tag-medium tag-fourth" data-service="四服" data-relation="旁系">叔伯曾孙女</div>
                            <div class="tag-medium tag-out-fifth" data-service="出五服" data-relation="旁系">堂曾孙女</div>
                        </div>
                        
                        <!-- 玄孙行（四服） -->
                        <div class="flex justify-center items-center gap-1 w-full">
                            <div class="tag-medium tag-out-fifth" data-service="出五服" data-relation="旁系">叔伯玄孙</div>
                            <div class="tag-medium tag-fourth" data-service="四服" data-relation="四世孙">玄孙</div>
                            <div class="tag-medium tag-out-fifth" data-service="出五服" data-relation="旁系">叔伯玄孙女</div>
                        </div>
                        
                        <!-- 来孙（五服） -->
                        <div class="flex justify-center w-full">
                            <div class="tag-medium tag-out-fifth" data-service="出五服" data-relation="五世孙">来孙</div>
                        </div>
                        
                        <!-- 超出五服（基础色） -->
                        <div class="flex justify-center w-full">
                            <div class="tag-medium tag-base" data-relation="六世孙">晜孙</div>
                        </div>
                        <div class="flex justify-center w-full">
                            <div class="tag-medium tag-base" data-relation="七世孙">仍孙</div>
                        </div>
                        <div class="flex justify-center w-full">
                            <div class="tag-medium tag-base" data-relation="八世孙">云孙</div>
                        </div>
                        <div class="flex justify-center w-full" id="ersun-row">
                            <div class="tag-medium tag-base" data-relation="九世孙">耳孙</div>
                        </div>
                    </div>
                </div>

                <!-- 左侧标注 -->
                <div class="absolute left-0 top-0 bottom-0 flex items-start" style="width: 50px; margin-left: 5px;">
                    <div class="relative w-full h-full">
                        <div class="writing-vertical text-[#8b6914] font-bold tracking-widest absolute" 
                             style="left: 25px; top: 120px; height: 180px; font-size: 16px;">
                            【横看能知亲疏远近】
                        </div>
                        <div class="writing-vertical text-[#8b6914] font-bold tracking-widest absolute" 
                             style="left: 25px; bottom: 80px; height: 120px; font-size: 16px;">
                            【左右谓五服】
                        </div>
                    </div>
                </div>
                
                <!-- 右侧标注 -->
                <div class="absolute right-0 top-0 bottom-0 flex items-start" style="width: 50px; margin-right: 5px;">
                    <div class="relative w-full h-full">
                        <div class="writing-vertical text-[#8b6914] font-bold tracking-widest absolute" 
                             style="right: 25px; top: 120px; height: 180px; font-size: 16px;">
                            【纵看可通血缘关系】
                        </div>
                        <div class="writing-vertical text-[#8b6914] font-bold tracking-widest absolute" 
                             style="right: 25px; bottom: 80px; height: 120px; font-size: 16px;">
                            【上下言九族】
                        </div>
                    </div>
                </div>
            </div>
            <style>
                .writing-vertical {
                    writing-mode: vertical-rl;
                    text-orientation: upright;
                    letter-spacing: 0.15em;
                    white-space: nowrap;
                    z-index: 10;
                    line-height: 2;
                }
                
                /* 统一标签样式 */
                .tag-medium {
                    display: inline-flex;
                    align-items: center;
                    justify-content: center;
                    min-width: 67px;
                    height: 32px;
                    padding: 0 4px;
                    border-width: 1px;
                    border-style: solid;
                    border-radius: 4px;
                    font-size: 11px;
                    text-align: center;
                    white-space: nowrap;
                    box-sizing: border-box;
                    flex-shrink: 0;
                    font-weight: 500;
                    transition: all 0.2s ease;
                    position: relative;
                    cursor: help;
                }
                
                /* 悬浮效果 */
                .tag-medium:hover {
                    transform: translateY(-2px);
                    box-shadow: 0 4px 8px rgba(0,0,0,0.15);
                    z-index: 30;
                }
                
                /* 自定义提示框 - 使用 attr() 显示数据 */
                .tag-medium:hover::after {
                    content: attr(data-service) " " attr(data-relation);
                    position: absolute;
                    bottom: 100%;
                    left: 50%;
                    transform: translateX(-50%);
                    background: #333;
                    color: white;
                    padding: 4px 8px;
                    border-radius: 4px;
                    font-size: 10px;
                    white-space: nowrap;
                    pointer-events: none;
                    margin-bottom: 4px;
                    z-index: 40;
                    box-shadow: 0 2px 4px rgba(0,0,0,0.2);
                }
                
                .tag-medium:hover::before {
                    content: '';
                    position: absolute;
                    bottom: 100%;
                    left: 50%;
                    transform: translateX(-50%);
                    border-width: 4px;
                    border-style: solid;
                    border-color: #333 transparent transparent transparent;
                    margin-bottom: -4px;
                    z-index: 40;
                }
                
                /* 基础色（无服） */
                .tag-base {
                    background-color: #f0f0f0;
                    border-color: #c9b896;
                    color: #5a4a3a;
                }
                
                /* 一服（最深 #dabf9a） */
                .tag-first {
                    background-color: #dabf9a;
                    border-color: #b58f5a;
                    color: #3d2b18;
                }
                
                /* 二服（更深 #e3ccad） */
                .tag-second {
                    background-color: #e3ccad;
                    border-color: #c9a064;
                    color: #49341e;
                }
                
                /* 三服（更深 #ecd9c0） */
                .tag-third {
                    background-color: #ecd9c0;
                    border-color: #b58b4f;
                    color: #5a4024;
                }
                
                /* 四服（稍深 #f5e6d3） */
                .tag-fourth {
                    background-color: #f5e6d3;
                    border-color: #c9a064;
                    color: #6b4f2e;
                }

                /* 五服 */
                .tag-fifth {
                    background-color: #f9e9d1;
                    border-color: #c9a064;
                    color: #6b4f2e;
                }
                
                /* 出五服（最浅 #fef3e2） */
                .tag-out-fifth {
                    background-color: #fef3e2;
                    border-color: #d4a574;
                    color: #7c5e3a;
                }
                
                /* 自身特殊颜色 */
                .tag-self {
                    background: linear-gradient(135deg, #8b6914, #a08040);
                    border-color: #6b4f1a;
                    color: white;
                    font-weight: bold;
                    min-width: 67px;
                    height: 38px;
                    font-size: 14px;
                    box-shadow: 0 2px 8px rgba(139, 105, 20, 0.3);
                }
                
                .tag-self:hover {
                    box-shadow: 0 6px 12px rgba(139, 105, 20, 0.4);
                }
                
                /* 确保所有行不换行 */
                .flex.justify-center.items-center.gap-1 {
                    flex-wrap: nowrap;
                    gap: 4px;
                    margin: 2px 0;
                    width: 100%;
                }
                
                .my-2 {
                    margin-top: 0.5rem;
                    margin-bottom: 0.5rem;
                }
            </style>
        `;
        const page = this.createPageContainer('2', frontContent);
        this.bookContainer.appendChild(page);
    }

    addMemberPage(member, pageIndex) {
        const isMale = member.gender === '男';
        const genderClass = isMale ? 'border-blue-200 text-blue-700 bg-blue-50' : 'border-pink-200 text-pink-700 bg-pink-50';
        const lifeStatus = member.alive ? '在世' : '已故';
        const birthDate = member.birth_date || '-';
        const deathDate = member.death_date || (member.alive ? '' : '-');
        const fatherName = member.father_name || '未记录';
        const spouse = member.spouse || '未记录';

        const frontContent = `
            <div class="w-full h-full bg-[#fdfbf7] rounded-r-lg shadow-2xl border-l-4 border-stone-300 flex flex-col relative overflow-hidden">
                <div class="absolute top-0 right-0 w-20 h-20 bg-gradient-to-bl from-amber-100/30 to-transparent pointer-events-none"></div>
                <div class="absolute bottom-0 left-0 w-20 h-20 bg-gradient-to-tr from-amber-100/30 to-transparent pointer-events-none"></div>

                <div class="shrink-0 bg-stone-100/50 p-4 sm:p-6 border-b border-stone-200">
                    <div class="flex items-center justify-between">
                        <div class="flex items-center gap-3">
                            <div class="p-2 bg-amber-100 rounded-full">
                                <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-user h-5 w-5 sm:h-6 sm:w-6 text-amber-700">
                                    <path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"></path>
                                    <circle cx="12" cy="7" r="4"></circle>
                                </svg>
                            </div>
                            <div>
                                <h2 class="text-xl sm:text-2xl font-serif font-bold text-stone-800">${member.name}</h2>
                                <p class="text-xs text-stone-500 font-serif mt-0.5">第 ${member.generation} 世 · 行 ${member.order_in_generation || 1}</p>
                            </div>
                        </div>
                        <div class="flex gap-1.5">
                            <div class="inline-flex items-center rounded-md border py-0.5 font-semibold transition-colors font-serif text-[10px] px-1.5 ${genderClass}">${member.gender}</div>
                            <div class="inline-flex items-center rounded-md border py-0.5 font-semibold transition-colors border-stone-300 text-stone-500 bg-stone-100 font-serif text-[10px] px-1.5">${lifeStatus}</div>
                        </div>
                    </div>
                </div>

                <div class="flex-1 overflow-y-auto p-4 sm:p-6 font-serif">
                    <div class="grid grid-cols-2 gap-3 sm:gap-4 mb-4">
                        <div class="space-y-0.5">
                            <span class="text-[10px] font-bold text-stone-400 uppercase tracking-wider">父亲</span>
                            <p class="text-sm text-stone-700">${fatherName}</p>
                        </div>
                        <div class="space-y-0.5">
                            <span class="text-[10px] font-bold text-stone-400 uppercase tracking-wider">配偶</span>
                            <p class="text-sm text-stone-700">${spouse}</p>
                        </div>
                        <div class="space-y-0.5">
                            <span class="text-[10px] font-bold text-stone-400 uppercase tracking-wider">生辰</span>
                            <p class="text-sm text-stone-700">${birthDate}</p>
                        </div>
                        <div class="space-y-0.5">
                            <span class="text-[10px] font-bold text-stone-400 uppercase tracking-wider">卒年</span>
                            <p class="text-sm text-stone-700">${deathDate}</p>
                        </div>
                        <div class="space-y-0.5 col-span-2">
                            <span class="text-[10px] font-bold text-stone-400 uppercase tracking-wider">居住地</span>
                            <p class="text-sm text-stone-700">${member.residence || '-'}</p>
                        </div>
                        <div class="space-y-0.5 col-span-2">
                            <span class="text-[10px] font-bold text-stone-400 uppercase tracking-wider">官职/头衔</span>
                            <p class="text-sm font-medium text-stone-800">${member.title || '-'}</p>
                        </div>
                    </div>

                    <div class="h-px bg-gradient-to-r from-transparent via-stone-300 to-transparent my-4"></div>

                    <div class="space-y-2">
                        <div class="flex items-center gap-2">
                            <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-scroll-text w-4 h-4 text-amber-600">
                                <path d="M15 12h-5"></path>
                                <path d="M15 8h-5"></path>
                                <path d="M19 17V5a2 2 0 0 0-2-2H4"></path>
                                <path d="M8 21h12a2 2 0 0 0 2-2v-1a1 1 0 0 0-1-1H11a1 1 0 0 0-1 1v1a2 2 0 1 1-4 0V5a2 2 0 1 0-4 0v2a1 1 0 0 0 1 1h3"></path>
                            </svg>
                            <span class="text-xs font-bold text-stone-500 uppercase tracking-wider">生平事迹</span>
                        </div>
                        <div class="bg-stone-50/50 rounded-md p-3 sm:p-4 border border-stone-100">
                            <div class="prose prose-stone max-w-none">
                                ${member.biography || '<p class="text-stone-400 italic">暂无生平事迹</p>'}
                            </div>
                        </div>
                    </div>
                </div>

                <div class="shrink-0 bg-stone-100/50 px-4 py-2 border-t border-stone-200 flex items-center justify-center">
                    <span class="text-xs text-stone-400 font-serif">第 ${pageIndex + 1} 页 / 共 ${this.totalPages} 页</span>
                </div>
            </div>
        `;

        const page = this.createPageContainer(pageIndex.toString(), frontContent);
        this.bookContainer.appendChild(page);
    }

    renderPages() {
        this.bookContainer.innerHTML = '';
        this.addCoverPage();
        this.addIntroPage();
        this.addAncestryPage(); // 添加祖宗十八代页面
        this.members.forEach((member, index) => {
            this.addMemberPage(member, index + 3); // 成员页从第3页开始
        });
        this.reorderPages();
        this.showPage(this.currentPage);
    }

    reorderPages() {
        const pages = Array.from(this.bookContainer.children);
        pages.sort((a, b) => {
            const pageA = parseInt(a.getAttribute('data-page') || '0');
            const pageB = parseInt(b.getAttribute('data-page') || '0');
            return pageA - pageB;
        });
        pages.forEach(page => this.bookContainer.appendChild(page));
    }

    showPage(pageNum) {
        const pages = Array.from(this.bookContainer.children);
        pages.forEach(page => {
            const p = parseInt(page.getAttribute('data-page') || '0');
            page.style.display = p === pageNum ? 'block' : 'none';
            page.style.transform = 'rotateY(0deg)';
            page.style.zIndex = p === pageNum ? '2' : '1';
        });
    }

    setupEventListeners() {
        const prevDesktop = document.getElementById('prevPageDesktop');
        const nextDesktop = document.getElementById('nextPageDesktop');
        const prevMobile = document.getElementById('prevPageMobile');
        const nextMobile = document.getElementById('nextPageMobile');

        if (prevDesktop) prevDesktop.addEventListener('click', (e) => { e.preventDefault(); this.prevPage(); });
        if (nextDesktop) nextDesktop.addEventListener('click', (e) => { e.preventDefault(); this.nextPage(); });
        if (prevMobile) prevMobile.addEventListener('click', (e) => { e.preventDefault(); this.prevPage(); });
        if (nextMobile) nextMobile.addEventListener('click', (e) => { e.preventDefault(); this.nextPage(); });

        document.addEventListener('keydown', (e) => {
            if (this.isFlipping) return;
            if (e.key === 'ArrowLeft') {
                e.preventDefault();
                this.prevPage();
            } else if (e.key === 'ArrowRight') {
                e.preventDefault();
                this.nextPage();
            } else if (e.key === 'f' || e.key === 'F') {
                e.preventDefault();
                this.toggleFullscreen();
            } else if (e.key === 'Escape') {
                if (document.fullscreenElement) {
                    document.exitFullscreen();
                }
                // 如果搜索对话框打开，按ESC关闭
                if (this.searchDialog) {
                    this.closeSearchDialog();
                }
            }
        });

        const fullscreenBtn = document.getElementById('fullscreenBtn');
        if (fullscreenBtn) {
            fullscreenBtn.addEventListener('click', (e) => {
                e.preventDefault();
                this.toggleFullscreen();
            });
        }

        const searchBtn = document.getElementById('searchBtn');
        if (searchBtn) {
            searchBtn.addEventListener('click', (e) => {
                e.preventDefault();
                this.showSearchDialog();
            });
        }

        const homeBtn = document.getElementById('homeBtn');
        if (homeBtn) homeBtn.addEventListener('click', (e) => { e.preventDefault(); this.goToPageDirect(0); });

        if (this.pageDots) {
            this.pageDots.addEventListener('click', (e) => {
                const dot = e.target.closest('button');
                if (dot && dot.dataset.page) {
                    e.preventDefault();
                    const targetPage = parseInt(dot.dataset.page);
                    if (targetPage !== this.currentPage && !this.isFlipping) {
                        this.goToPageDirect(targetPage);
                    }
                }
            });
        }

        // 监听全屏变化事件
        document.addEventListener('fullscreenchange', () => {
            this.handleFullscreenChange();
        });
        document.addEventListener('webkitfullscreenchange', () => {
            this.handleFullscreenChange();
        });
        document.addEventListener('mozfullscreenchange', () => {
            this.handleFullscreenChange();
        });
        document.addEventListener('MSFullscreenChange', () => {
            this.handleFullscreenChange();
        });
    }

    handleFullscreenChange() {
        const nav = document.querySelector('nav');
        if (document.fullscreenElement) {
            // 进入全屏
            if (nav) nav.style.display = 'none';
            if (this.bioContainer) this.bioContainer.style.paddingTop = '0';
            if (this.bookWrapper) {
                this.bookWrapper.style.minHeight = '100vh';
                this.bookWrapper.style.padding = '1rem';
            }
        } else {
            // 退出全屏
            if (nav) nav.style.display = '';
            if (this.bioContainer) this.bioContainer.style.paddingTop = '80px';
            if (this.bookWrapper) {
                this.bookWrapper.style.minHeight = '';
                this.bookWrapper.style.padding = '';
            }
        }
    }

    prevPage() {
        if (this.currentPage > 0 && !this.isFlipping) {
            // 添加一个小延迟防止快速点击
            this.flipToPage(this.currentPage - 1, 'prev');
        } else if (this.isFlipping) {
            console.log('正在翻页中，请稍候...');
        }
    }

    nextPage() {
        if (this.currentPage < this.totalPages - 1 && !this.isFlipping) {
            this.flipToPage(this.currentPage + 1, 'next');
        } else if (this.isFlipping) {
            console.log('正在翻页中，请稍候...');
        }
    }

    flipToPage(targetPage, direction) {
        if (this.isFlipping) return; // 如果正在翻页，直接返回
        
        this.isFlipping = true;
        this.updateNavButtons();

        const pages = Array.from(this.bookContainer.children);
        const currentPageEl = pages.find(p => parseInt(p.getAttribute('data-page') || '0') === this.currentPage);
        const targetPageEl = pages.find(p => parseInt(p.getAttribute('data-page') || '0') === targetPage);

        if (!currentPageEl || !targetPageEl) {
            this.isFlipping = false;
            this.updateNavButtons();
            return;
        }

        // 清除可能存在的旧事件监听
        const oldCurrentHandler = currentPageEl._transitionEndHandler;
        if (oldCurrentHandler) {
            currentPageEl.removeEventListener('transitionend', oldCurrentHandler);
        }
        const oldTargetHandler = targetPageEl._transitionEndHandler;
        if (oldTargetHandler) {
            targetPageEl.removeEventListener('transitionend', oldTargetHandler);
        }

        // 确保目标页显示
        targetPageEl.style.display = 'block';
        targetPageEl.style.transition = 'transform 0.6s cubic-bezier(0.4, 0, 0.2, 1)';
        currentPageEl.style.transition = 'transform 0.6s cubic-bezier(0.4, 0, 0.2, 1)';

        if (direction === 'next') {
            // 下一页：当前页向左旋转180度
            currentPageEl.style.zIndex = '3';
            targetPageEl.style.zIndex = '2';
            targetPageEl.style.transform = 'rotateY(0deg)';
            
            // 触发重绘
            void currentPageEl.offsetWidth;
            
            currentPageEl.style.transform = 'rotateY(-180deg)';

            const onTransitionEnd = () => {
                // 移除事件监听
                currentPageEl.removeEventListener('transitionend', onTransitionEnd);
                delete currentPageEl._transitionEndHandler;
                
                // 动画完成后的处理
                currentPageEl.style.display = 'none';
                currentPageEl.style.transform = 'rotateY(0deg)'; // 重置变换
                targetPageEl.style.zIndex = '2';

                this.currentPage = targetPage;
                
                // 隐藏其他所有页面
                pages.forEach(page => {
                    const p = parseInt(page.getAttribute('data-page') || '0');
                    if (p !== this.currentPage) {
                        page.style.display = 'none';
                    }
                });

                this.updatePageDots();
                this.updatePageInfo();
                this.isFlipping = false;
                this.updateNavButtons();
            };

            // 保存事件处理函数引用
            currentPageEl._transitionEndHandler = onTransitionEnd;
            currentPageEl.addEventListener('transitionend', onTransitionEnd, { once: true });

            // 设置超时保护，防止动画事件未触发
            setTimeout(() => {
                if (this.isFlipping && this.currentPage !== targetPage) {
                    console.log('翻页超时保护触发');
                    onTransitionEnd();
                }
            }, 800);

        } else {
            // 上一页：目标页从左侧旋转进入
            targetPageEl.style.zIndex = '3';
            currentPageEl.style.zIndex = '2';
            
            // 目标页初始在左侧（旋转 -180度）
            targetPageEl.style.transform = 'rotateY(-180deg)';
            
            // 触发重绘
            void targetPageEl.offsetWidth;

            // 使用requestAnimationFrame确保样式应用后再开始动画
            requestAnimationFrame(() => {
                targetPageEl.style.transform = 'rotateY(0deg)';
            });

            const onTransitionEnd = () => {
                // 移除事件监听
                targetPageEl.removeEventListener('transitionend', onTransitionEnd);
                delete targetPageEl._transitionEndHandler;
                
                // 动画完成，隐藏当前页
                currentPageEl.style.display = 'none';
                currentPageEl.style.transform = 'rotateY(0deg)';
                targetPageEl.style.zIndex = '2';

                this.currentPage = targetPage;
                
                // 隐藏其他所有页面
                pages.forEach(page => {
                    const p = parseInt(page.getAttribute('data-page') || '0');
                    if (p !== this.currentPage) {
                        page.style.display = 'none';
                    }
                });

                this.updatePageDots();
                this.updatePageInfo();
                this.isFlipping = false;
                this.updateNavButtons();
            };

            // 保存事件处理函数引用
            targetPageEl._transitionEndHandler = onTransitionEnd;
            targetPageEl.addEventListener('transitionend', onTransitionEnd, { once: true });

            // 设置超时保护
            setTimeout(() => {
                if (this.isFlipping && this.currentPage !== targetPage) {
                    console.log('翻页超时保护触发');
                    onTransitionEnd();
                }
            }, 800);
        }
    }

    goToPage(pageNum) {
        if (pageNum < 0 || pageNum >= this.totalPages || this.isFlipping) return;

        if (pageNum > this.currentPage) {
            const flipNext = () => {
                if (this.currentPage < pageNum && !this.isFlipping) {
                    this.flipToPage(this.currentPage + 1, 'next');
                    setTimeout(flipNext, 700);
                }
            };
            flipNext();
        } else if (pageNum < this.currentPage) {
            const flipPrev = () => {
                if (this.currentPage > pageNum && !this.isFlipping) {
                    this.flipToPage(this.currentPage - 1, 'prev');
                    setTimeout(flipPrev, 700);
                }
            };
            flipPrev();
        }
    }

    updatePageDots() {
        if (!this.pageDots) return;
        let dotsHtml = '';
        for (let i = 0; i < this.totalPages; i++) {
            let title = i === 0 ? '封面' : (i === 1 ? '简介' : (i === 2 ? '祖宗十八代' : (this.members[i - 3]?.name || `第${i}页`)));
            const activeClass = i === this.currentPage ? 'bg-amber-400 scale-125' : 'bg-white/30 hover:bg-white/50';
            dotsHtml += `<button class="w-2 h-2 rounded-full transition-all duration-300 ${activeClass}" data-page="${i}" title="${title}"></button>`;
        }
        this.pageDots.innerHTML = dotsHtml;
    }

    updatePageInfo() {
        if (!this.pageInfo) return;
        let info = this.currentPage === 0 ? '封面' : (this.currentPage === 1 ? '三槐堂王氏简介' : (this.currentPage === 2 ? '祖宗十八代' : (this.members[this.currentPage - 3]?.name || `第${this.currentPage}页`)));
        this.pageInfo.textContent = info;
    }

    updateNavButtons() {
        const prevDesktop = document.getElementById('prevPageDesktop');
        const nextDesktop = document.getElementById('nextPageDesktop');
        const prevMobile = document.getElementById('prevPageMobile');
        const nextMobile = document.getElementById('nextPageMobile');
        const disabled = this.isFlipping;

        if (prevDesktop) prevDesktop.disabled = this.currentPage === 0 || disabled;
        if (prevMobile) prevMobile.disabled = this.currentPage === 0 || disabled;
        if (nextDesktop) nextDesktop.disabled = this.currentPage === this.totalPages - 1 || disabled;
        if (nextMobile) nextMobile.disabled = this.currentPage === this.totalPages - 1 || disabled;
    }

    toggleFullscreen() {
        if (document.fullscreenElement) {
            document.exitFullscreen();
        } else {
            // 让整个页面进入全屏，但我们会通过handleFullscreenChange隐藏导航栏
            document.documentElement.requestFullscreen();
        }
    }

    // 关闭搜索对话框
    closeSearchDialog() {
        if (this.searchDialog) {
            this.searchDialog.remove();
            this.searchDialog = null;
        }
    }

    // 创建搜索结果项
    createSearchResultItem(member) {
        const pageNum = 3 + this.members.findIndex(m => m.id === member.id);
        const item = document.createElement('button');
        item.className = 'w-full px-4 py-3 text-left hover:bg-stone-700 transition-colors flex items-center gap-3';
        item.innerHTML = `
            <div class="w-8 h-8 rounded-full bg-amber-900/50 flex items-center justify-center">
                <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-user w-4 h-4 text-amber-400" aria-hidden="true">
                    <path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"></path>
                    <circle cx="12" cy="7" r="4"></circle>
                </svg>
            </div>
            <div>
                <p class="text-white font-medium">${member.name}</p>
                <p class="text-xs text-stone-400">第 ${member.generation} 世 · 第 ${pageNum + 1} 页</p>
            </div>
        `;

        item.addEventListener('click', () => {
            this.goToPageDirect(pageNum);
            this.closeSearchDialog();
        });

        return item;
    }

    // 更新搜索结果
    updateSearchResults(searchTerm) {
        const searchResults = this.searchDialog.querySelector('.search-results');
        if (!searchResults) return;

        searchResults.innerHTML = '';

        if (!searchTerm) return;

        const matchedMembers = this.members.filter(m => 
            m.name.toLowerCase().includes(searchTerm.toLowerCase())
        );

        if (matchedMembers.length === 0) {
            searchResults.innerHTML = '<div class="p-4 text-center text-stone-400">未找到相关成员</div>';
            return;
        }

        matchedMembers.forEach(member => {
            searchResults.appendChild(this.createSearchResultItem(member));
        });
    }

    showSearchDialog() {
        if (this.members.length === 0) {
            alert('暂无成员数据');
            return;
        }

        // 如果已有对话框，先关闭
        this.closeSearchDialog();

        // 创建对话框容器
        this.searchDialog = document.createElement('div');
        this.searchDialog.className = 'fixed inset-0 z-50 flex items-start justify-center pt-20 px-4';
        this.searchDialog.style.backgroundColor = 'rgba(0, 0, 0, 0.5)';
        this.searchDialog.style.backdropFilter = 'blur(4px)';

        // 创建对话框内容
        const dialogContent = document.createElement('div');
        dialogContent.className = 'bg-stone-800 rounded-lg shadow-2xl w-full max-w-md mx-4 overflow-hidden border border-stone-700';

        // 搜索框头部
        const header = document.createElement('div');
        header.className = 'p-4 border-b border-stone-700 flex items-center gap-3';
        header.innerHTML = `
            <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-search w-5 h-5 text-stone-400" aria-hidden="true">
                <path d="m21 21-4.34-4.34"></path>
                <circle cx="11" cy="11" r="8"></circle>
            </svg>
            <input type="text" class="search-input flex-1 h-9 bg-transparent border-none text-white placeholder:text-stone-500 focus-visible:ring-0 text-base" placeholder="输入人物姓名...">
            <button class="close-search inline-flex items-center justify-center w-8 h-8 text-stone-400 hover:text-white">
                <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-x w-4 h-4" aria-hidden="true">
                    <path d="M18 6 6 18"></path>
                    <path d="m6 6 12 12"></path>
                </svg>
            </button>
        `;

        // 搜索结果容器
        const resultsContainer = document.createElement('div');
        resultsContainer.className = 'search-results max-h-96 overflow-y-auto';

        dialogContent.appendChild(header);
        dialogContent.appendChild(resultsContainer);
        this.searchDialog.appendChild(dialogContent);
        document.body.appendChild(this.searchDialog);

        // 获取输入框和关闭按钮
        const searchInput = this.searchDialog.querySelector('.search-input');
        const closeBtn = this.searchDialog.querySelector('.close-search');

        // 绑定搜索事件
        searchInput.addEventListener('input', (e) => {
            this.updateSearchResults(e.target.value);
        });

        // 绑定关闭事件
        closeBtn.addEventListener('click', () => {
            this.closeSearchDialog();
        });

        // 点击背景关闭
        this.searchDialog.addEventListener('click', (e) => {
            if (e.target === this.searchDialog) {
                this.closeSearchDialog();
            }
        });

        // 自动聚焦到输入框
        setTimeout(() => searchInput.focus(), 100);
    }
}

// 初始化
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => new BiographyBook());
} else {
    new BiographyBook();
}