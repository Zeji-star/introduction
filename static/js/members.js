document.addEventListener('DOMContentLoaded', function() {
    let selectedIds = new Set();
    let membersData = [];
    let maleMembers = [];
    let allMembers = []; // 存储所有成员

    const searchForm = document.getElementById('searchForm');
    const searchInput = document.getElementById('searchInput');
    const selectAll = document.getElementById('selectAll');
    const memberTableBody = document.getElementById('memberTableBody');
    const paginationInfo = document.getElementById('paginationInfo');
    const selectedCountSpan = document.getElementById('selectedCount');
    const batchDeleteBtn = document.getElementById('batchDeleteBtn');
    const importBtn = document.getElementById('importBtn');
    const importDialog = document.getElementById('importDialog');
    const cancelImport = document.getElementById('cancelImport');
    const closeImport = document.getElementById('closeImport');
    const confirmImport = document.getElementById('confirmImport');
    const importFile = document.getElementById('importFile');
    const downloadTemplate = document.getElementById('downloadTemplate');
    const addBtn = document.getElementById('addBtn');
    const readonlyDialog = document.getElementById('readonlyDialog');
    const closeReadonlyDialog = document.getElementById('closeReadonlyDialog');

    // 检测运行模式
    const isDynamic = window.location.protocol === 'http:' || window.location.protocol === 'https:';
    
    console.log('运行模式:', isDynamic ? '动态' : '静态');
    console.log('协议:', window.location.protocol);

    // 只读模式提示
    if (!isDynamic && readonlyDialog) {
        setTimeout(() => {
            readonlyDialog.showModal();
        }, 500);
    }

    if (closeReadonlyDialog) {
        closeReadonlyDialog.addEventListener('click', () => {
            readonlyDialog.close();
        });
    }

    // 加载所有男性成员（用于父亲选择器）- 只在动态模式使用
    async function loadMaleMembers() {
        if (!isDynamic) return;
        try {
            const res = await fetch('/api/members?per_page=1000');
            if (!res.ok) throw new Error('加载失败');
            const data = await res.json();
            maleMembers = data.items.filter(m => m.gender === '男').sort((a, b) => a.generation - b.generation);
            console.log('加载男性成员:', maleMembers.length);
        } catch (error) {
            console.error('加载男性成员失败:', error);
        }
    }

    // 加载数据 - 一次性加载全部
    async function loadMembers(search = '') {
        try {
            console.log('开始加载成员数据，搜索词:', search);
            
            // 显示加载状态
            memberTableBody.innerHTML = `<tr><td colspan="15" class="text-center py-8"><div class="flex justify-center"><div class="loading-spinner"></div> 加载中...</div></td></tr>`;
            
            if (isDynamic) {
                // 动态模式：从 API 加载全部数据
                const url = `/api/members?per_page=1000&search=${encodeURIComponent(search)}`;
                console.log('动态模式加载数据:', url);
                const res = await fetch(url);
                if (!res.ok) throw new Error(`加载失败: ${res.status}`);
                const data = await res.json();
                console.log('动态模式返回数据:', data);
                allMembers = data.items || [];
                
                // 过滤
                if (search) {
                    allMembers = allMembers.filter(m => 
                        m.name && m.name.toLowerCase().includes(search.toLowerCase())
                    );
                }
                
                // 排序
                allMembers.sort((a, b) => a.id - b.id);
            } else {
                // 静态模式：从全局变量加载
                console.log('静态模式加载数据');
                
                // 检查是否有嵌入的数据
                if (!window.STATIC_DATA || !window.STATIC_DATA.members) {
                    throw new Error('无法加载静态数据，请确保 data.js 文件已正确引入');
                }
                
                // 使用嵌入的数据
                allMembers = window.STATIC_DATA.members || [];
                console.log('静态模式原始数据条数:', allMembers.length);
                
                // 过滤
                if (search) {
                    allMembers = allMembers.filter(m => 
                        m.name && m.name.toLowerCase().includes(search.toLowerCase())
                    );
                }
                
                // 排序
                allMembers.sort((a, b) => a.id - b.id);
            }
            
            membersData = allMembers;
            renderTable(membersData);
            
            // 更新记录总数显示
            if (paginationInfo) {
                paginationInfo.textContent = `共 ${membersData.length} 条记录`;
            }
            
            selectedIds.clear();
            updateSelectedCount();
            
            if (selectAll) {
                selectAll.checked = false;
                selectAll.indeterminate = false;
            }
            
            // 静态模式禁用复选框
            if (!isDynamic) {
                document.querySelectorAll('.row-checkbox').forEach(cb => {
                    if (cb) cb.disabled = true;
                });
                if (selectAll) selectAll.disabled = true;
            }
            
        } catch (error) {
            console.error('加载成员失败:', error);
            // 显示错误信息到表格
            memberTableBody.innerHTML = `<tr><td colspan="15" class="text-center py-8 text-red-600">加载数据失败: ${error.message}</td></tr>`;
        }
    }

    function renderTable(members) {
        if (!members || members.length === 0) {
            memberTableBody.innerHTML = `<tr><td colspan="15" class="text-center py-8 text-gray-500">暂无数据</td></tr>`;
            return;
        }
        
        console.log('渲染表格，数据条数:', members.length);
        
        let html = '';
        members.forEach(m => {
            const checked = selectedIds.has(m.id) ? 'checked' : '';
            const spouse = m.spouse || '-';
            const father = m.father_name || '-';
            const rowState = checked ? 'data-state="selected"' : '';
            const checkboxDisabled = !isDynamic ? 'disabled' : '';
            
            html += `<tr data-slot="table-row" class="hover:bg-blue-50 data-[state=selected]:bg-blue-100 border-b border-gray-200 transition-colors duration-150 cursor-pointer" ${rowState} data-id="${m.id}">
                <td data-slot="table-cell" class="p-2 align-middle whitespace-nowrap" onclick="event.stopPropagation()">
                    <button type="button" role="checkbox" aria-checked="${checked}" data-state="${checked ? 'checked' : 'unchecked'}" value="on" class="row-checkbox peer h-4 w-4 shrink-0 rounded-sm border border-gray-400 shadow focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-blue-500 data-[state=checked]:bg-blue-600 data-[state=checked]:text-white" data-id="${m.id}" ${checkboxDisabled}>
                        ${checked ? '<span data-state="checked" class="flex items-center justify-center text-current" style="pointer-events: none;"><svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-check h-4 w-4"><path d="M20 6 9 17l-5-5"></path></svg></span>' : ''}
                    </button>
                </td>
                <td data-slot="table-cell" class="p-2 align-middle whitespace-nowrap font-mono text-gray-700">${m.id}</td>
                <td data-slot="table-cell" class="p-2 align-middle whitespace-nowrap font-medium">
                    <button type="button" class="text-blue-600 hover:underline cursor-pointer text-left view-member" data-id="${m.id}">${m.name}</button>
                </td>
                <td data-slot="table-cell" class="p-2 align-middle whitespace-nowrap text-gray-700">${m.generation}</td>
                <td data-slot="table-cell" class="p-2 align-middle whitespace-nowrap text-gray-700">${m.order_in_generation || 1}</td>
                <td data-slot="table-cell" class="p-2 align-middle whitespace-nowrap father-cell text-gray-700" data-member-id="${m.id}">${father}</td>
                <td data-slot="table-cell" class="p-2 align-middle whitespace-nowrap">
                    <span class="${m.gender === '男' ? 'text-blue-600' : 'text-pink-600'}">${m.gender}</span>
                </td>
                <td data-slot="table-cell" class="p-2 align-middle whitespace-nowrap text-gray-700">${m.birth_date || '-'}</td>
                <td data-slot="table-cell" class="p-2 align-middle whitespace-nowrap text-gray-700">${m.death_date || '-'}</td>
                <td data-slot="table-cell" class="p-2 align-middle whitespace-nowrap text-gray-700">${m.residence || '-'}</td>
                <td data-slot="table-cell" class="p-2 align-middle whitespace-nowrap text-gray-700">${m.title || '-'}</td>
                <td data-slot="table-cell" class="p-2 align-middle whitespace-nowrap">
                    <span class="${m.alive ? 'text-green-600' : 'text-gray-500'}">${m.alive ? '是' : '否'}</span>
                </td>
                <td data-slot="table-cell" class="p-2 align-middle whitespace-nowrap spouse-cell text-gray-700" data-member-id="${m.id}">${spouse}</td>
                <td data-slot="table-cell" class="p-2 align-middle whitespace-nowrap">
                    ${m.biography ? 
                        `<button class="inline-flex items-center justify-center gap-2 whitespace-nowrap font-medium transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-blue-500 disabled:pointer-events-none disabled:opacity-50 text-blue-600 underline-offset-4 hover:underline rounded-md text-xs h-auto p-0 view-bio" data-id="${m.id}">查看</button>` : 
                        '-'
                    }
                </td>
                <td data-slot="table-cell" class="p-2 align-middle whitespace-nowrap text-gray-500">${m.updated_at || '-'}</td>
            </tr>`;
        });
        memberTableBody.innerHTML = html;

        // 绑定行内按钮事件（静态和动态模式都可用）
        document.querySelectorAll('.view-member, .view-bio').forEach(btn => {
            btn.addEventListener('click', e => {
                e.stopPropagation();
                const id = e.target.dataset.id;
                // 静态模式下跳转到对应的静态页面
                if (!isDynamic) {
                    window.location.href = `static_biography.html?id=${id}`;
                } else {
                    window.location.href = `/biography?id=${id}`;
                }
            });
        });
        
        // 绑定行点击事件
        document.querySelectorAll('tr[data-slot="table-row"]').forEach(row => {
            row.addEventListener('click', (e) => {
                // 如果点击的是按钮或复选框，不处理行点击
                if (e.target.closest('button') || e.target.closest('.row-checkbox')) {
                    return;
                }
                
                // 在动态模式下，可以添加选中行的效果
                if (isDynamic) {
                    const checkbox = row.querySelector('.row-checkbox');
                    if (checkbox) {
                        checkbox.click();
                    }
                }
            });
        });
        
        // 绑定复选框事件 - 只在动态模式有效
        if (isDynamic) {
            document.querySelectorAll('.row-checkbox').forEach(cb => {
                cb.addEventListener('click', e => {
                    e.stopPropagation();
                    const id = parseInt(e.currentTarget.dataset.id);
                    const isChecked = e.currentTarget.getAttribute('data-state') === 'checked';
                    const newState = !isChecked;
                    
                    e.currentTarget.setAttribute('data-state', newState ? 'checked' : 'unchecked');
                    e.currentTarget.setAttribute('aria-checked', newState);
                    
                    if (newState) {
                        e.currentTarget.innerHTML = '<span data-state="checked" class="flex items-center justify-center text-current" style="pointer-events: none;"><svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-check h-4 w-4"><path d="M20 6 9 17l-5-5"></path></svg></span>';
                        selectedIds.add(id);
                    } else {
                        e.currentTarget.innerHTML = '';
                        selectedIds.delete(id);
                    }
                    
                    const row = e.currentTarget.closest('tr');
                    if (row) {
                        if (newState) {
                            row.setAttribute('data-state', 'selected');
                        } else {
                            row.removeAttribute('data-state');
                        }
                    }
                    
                    updateSelectedCount();
                    updateSelectAllState();
                });
            });
        }
    }

    function updateSelectAllState() {
        if (!selectAll || !isDynamic) return;
        
        const totalRows = document.querySelectorAll('.row-checkbox').length;
        const checkedRows = selectedIds.size;
        
        if (checkedRows === 0) {
            selectAll.checked = false;
            selectAll.indeterminate = false;
        } else if (checkedRows === totalRows) {
            selectAll.checked = true;
            selectAll.indeterminate = false;
        } else {
            selectAll.indeterminate = true;
        }
    }

    function updateSelectedCount() {
        if (!isDynamic || !selectedCountSpan) return;
        selectedCountSpan.textContent = selectedIds.size;
    }

    if (searchForm) {
        searchForm.addEventListener('submit', e => {
            e.preventDefault();
            loadMembers(searchInput.value);
        });
    }

    // 以下功能只在动态模式有效
    if (isDynamic) {
        if (selectAll) {
            selectAll.addEventListener('click', (e) => {
                if (selectAll.indeterminate) {
                    selectAll.indeterminate = false;
                    selectAll.checked = true;
                }
            });

            selectAll.addEventListener('change', e => {
                const checked = e.target.checked;
                const checkboxes = document.querySelectorAll('.row-checkbox');
                
                checkboxes.forEach(cb => {
                    const id = parseInt(cb.dataset.id);
                    
                    cb.setAttribute('data-state', checked ? 'checked' : 'unchecked');
                    cb.setAttribute('aria-checked', checked);
                    
                    if (checked) {
                        cb.innerHTML = '<span data-state="checked" class="flex items-center justify-center text-current" style="pointer-events: none;"><svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-check h-4 w-4"><path d="M20 6 9 17l-5-5"></path></svg></span>';
                        selectedIds.add(id);
                    } else {
                        cb.innerHTML = '';
                        selectedIds.delete(id);
                    }
                    
                    const row = cb.closest('tr');
                    if (row) {
                        if (checked) {
                            row.setAttribute('data-state', 'selected');
                        } else {
                            row.removeAttribute('data-state');
                        }
                    }
                });
                
                updateSelectedCount();
            });
        }

        if (batchDeleteBtn) {
            batchDeleteBtn.addEventListener('click', async () => {
                if (selectedIds.size === 0) return;
                if (!confirm(`确定删除选中的 ${selectedIds.size} 位成员吗？`)) return;
                
                try {
                    const res = await fetch('/api/members/batch', {
                        method: 'DELETE',
                        headers: {'Content-Type': 'application/json'},
                        body: JSON.stringify({ids: Array.from(selectedIds)})
                    });
                    if (res.ok) {
                        await loadMembers(searchInput.value);
                        if (selectAll) {
                            selectAll.checked = false;
                            selectAll.indeterminate = false;
                        }
                    }
                } catch (error) {
                    alert('删除失败：' + error.message);
                }
            });
        }

        // 批量导入弹窗
        if (importBtn) {
            importBtn.addEventListener('click', () => importDialog.showModal());
        }
        if (cancelImport) {
            cancelImport.addEventListener('click', () => importDialog.close());
        }
        if (closeImport) {
            closeImport.addEventListener('click', () => importDialog.close());
        }

        if (downloadTemplate) {
            downloadTemplate.addEventListener('click', () => {
                window.location.href = '/api/import/template';
            });
        }

        if (confirmImport) {
            confirmImport.addEventListener('click', async () => {
                const file = importFile.files[0];
                if (!file) {
                    alert('请选择要导入的文件');
                    return;
                }
                
                const originalText = confirmImport.textContent;
                confirmImport.textContent = '导入中...';
                confirmImport.disabled = true;
                
                const formData = new FormData();
                formData.append('file', file);
                
                try {
                    const res = await fetch('/api/import', {
                        method: 'POST',
                        body: formData
                    });
                    
                    const result = await res.json();
                    
                    if (!res.ok) {
                        throw new Error(result.error || '导入失败');
                    }
                    
                    let message = `✅ 导入完成！\n`;
                    message += `成功导入 ${result.success} 条成员记录\n`;
                    if (result.relationships_created) {
                        message += `创建 ${result.relationships_created} 条关系\n`;
                    }
                    if (result.errors && result.errors.length > 0) {
                        message += `\n❌ 错误 ${result.errors.length} 条：\n`;
                        message += result.errors.slice(0, 5).join('\n');
                        if (result.errors.length > 5) {
                            message += `\n... 还有 ${result.errors.length - 5} 条错误`;
                        }
                    }
                    
                    alert(message);
                    
                    importDialog.close();
                    importFile.value = '';
                    await loadMembers(searchInput.value);
                    await loadMaleMembers();
                    
                } catch (error) {
                    console.error('导入错误:', error);
                    alert('导入失败：' + error.message);
                } finally {
                    confirmImport.textContent = originalText;
                    confirmImport.disabled = false;
                }
            });
        }

        // 新增成员功能
        if (addBtn) {
            addBtn.addEventListener('click', async () => {
                await loadMaleMembers();
                
                const dialog = document.createElement('dialog');
                dialog.className = 'bg-white rounded-lg border border-gray-200 p-0 shadow-lg max-w-[600px] w-full max-h-[90vh] overflow-hidden';
                dialog.innerHTML = `
                    <div data-slot="dialog-header" class="flex flex-col gap-2 text-center sm:text-left px-6 py-4 border-b border-gray-200">
                        <h2 class="text-lg font-semibold text-gray-800">新增成员</h2>
                        <p class="text-gray-500 text-sm">填写成员信息后点击保存</p>
                    </div>
                    <form id="addMemberForm" class="flex flex-col flex-1 overflow-hidden">
                        <div class="flex-1 overflow-y-auto px-6 py-4">
                            <div class="grid gap-4" id="form-fields">
                                <div class="grid grid-cols-4 items-center gap-4">
                                    <label class="text-sm font-medium text-right text-gray-700" for="name">姓名 *</label>
                                    <input class="col-span-3 flex h-9 rounded-md border border-gray-300 bg-white px-3 py-1 text-base shadow-sm text-gray-800" id="name" required>
                                </div>
                                
                                <div class="grid grid-cols-4 items-center gap-4">
                                    <label class="text-sm font-medium text-right text-gray-700" for="gender">性别 *</label>
                                    <select class="col-span-3 flex h-9 rounded-md border border-gray-300 bg-white px-3 py-1 text-base shadow-sm text-gray-800" id="gender" required>
                                        <option value="">请选择性别</option>
                                        <option value="男">男</option>
                                        <option value="女">女</option>
                                    </select>
                                </div>
                                
                                <div class="grid grid-cols-4 items-center gap-4">
                                    <label class="text-sm font-medium text-right text-gray-700" for="generation">世代 *</label>
                                    <input type="number" class="col-span-3 flex h-9 rounded-md border border-gray-300 bg-white px-3 py-1 text-base shadow-sm text-gray-800" id="generation" required>
                                </div>
                                
                                <div class="grid grid-cols-4 items-center gap-4">
                                    <label class="text-sm font-medium text-right text-gray-700" for="order_in_generation">排行</label>
                                    <input type="number" class="col-span-3 flex h-9 rounded-md border border-gray-300 bg-white px-3 py-1 text-base shadow-sm text-gray-800" id="order_in_generation" value="1">
                                </div>
                            </div>
                        </div>
                        
                        <div class="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end px-6 py-4 border-t border-gray-200">
                            <button type="button" class="cancel-btn inline-flex items-center justify-center rounded-md text-sm font-medium border border-gray-300 bg-white shadow-sm hover:bg-gray-50 h-9 px-4 py-2 text-gray-700">取消</button>
                            <button type="submit" class="inline-flex items-center justify-center rounded-md text-sm font-medium bg-blue-600 text-white shadow hover:bg-blue-700 h-9 px-4 py-2">保存</button>
                        </div>
                    </form>
                    <button type="button" class="close-btn absolute top-4 right-4 opacity-70 hover:opacity-100">
                        <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-x h-4 w-4 text-gray-600"><path d="M18 6 6 18"></path><path d="m6 6 12 12"></path></svg>
                    </button>
                `;
                
                document.body.appendChild(dialog);
                
                const formFields = dialog.querySelector('#form-fields');
                
                // 父亲选择器
                const fatherRow = document.createElement('div');
                fatherRow.className = 'grid grid-cols-4 items-center gap-4';
                fatherRow.innerHTML = '<label class="text-sm font-medium text-right text-gray-700">父亲</label>';
                const fatherCol = document.createElement('div');
                fatherCol.className = 'col-span-3';
                fatherCol.appendChild(createFatherSelector('', (value) => {
                    console.log('Selected father:', value);
                }));
                fatherRow.appendChild(fatherCol);
                formFields.appendChild(fatherRow);
                
                // 生辰选择器
                const birthdaySelector = createDateSelector('birthday', '生辰');
                formFields.appendChild(birthdaySelector.container);
                
                // 卒年选择器
                const deathdaySelector = createDateSelector('deathday', '卒年');
                formFields.appendChild(deathdaySelector.container);
                
                // 居住地
                const residenceRow = document.createElement('div');
                residenceRow.className = 'grid grid-cols-4 items-center gap-4';
                residenceRow.innerHTML = `
                    <label class="text-sm font-medium text-right text-gray-700" for="residence">居住地</label>
                    <input class="col-span-3 flex h-9 rounded-md border border-gray-300 bg-white px-3 py-1 text-base shadow-sm text-gray-800" id="residence">
                `;
                formFields.appendChild(residenceRow);
                
                // 官职
                const titleRow = document.createElement('div');
                titleRow.className = 'grid grid-cols-4 items-center gap-4';
                titleRow.innerHTML = `
                    <label class="text-sm font-medium text-right text-gray-700" for="title">官职</label>
                    <input class="col-span-3 flex h-9 rounded-md border border-gray-300 bg-white px-3 py-1 text-base shadow-sm text-gray-800" id="title">
                `;
                formFields.appendChild(titleRow);
                
                // 配偶
                const spouseRow = document.createElement('div');
                spouseRow.className = 'grid grid-cols-4 items-center gap-4';
                spouseRow.innerHTML = `
                    <label class="text-sm font-medium text-right text-gray-700" for="spouse">配偶</label>
                    <input class="col-span-3 flex h-9 rounded-md border border-gray-300 bg-white px-3 py-1 text-base shadow-sm text-gray-800" id="spouse">
                `;
                formFields.appendChild(spouseRow);
                
                // 在世状态
                const aliveRow = document.createElement('div');
                aliveRow.className = 'grid grid-cols-4 items-center gap-4';
                aliveRow.innerHTML = `
                    <label class="text-sm font-medium text-right text-gray-700" for="alive">是否在世</label>
                    <div class="col-span-3 flex items-center space-x-2">
                        <input type="checkbox" id="alive" checked class="h-4 w-4 rounded border border-gray-400 text-blue-600">
                        <label for="alive" class="text-gray-700">在世</label>
                    </div>
                `;
                formFields.appendChild(aliveRow);
                
                // 生平事迹
                const bioRow = document.createElement('div');
                bioRow.className = 'grid grid-cols-4 items-start gap-4';
                bioRow.innerHTML = `
                    <label class="text-sm font-medium text-right pt-2 text-gray-700" for="biography">生平事迹</label>
                    <textarea class="col-span-3 flex min-h-[100px] rounded-md border border-gray-300 bg-white px-3 py-2 text-base shadow-sm text-gray-800" id="biography" placeholder="请输入生平事迹..."></textarea>
                `;
                formFields.appendChild(bioRow);
                
                dialog.showModal();
                
                const closeBtn = dialog.querySelector('.close-btn');
                const cancelBtn = dialog.querySelector('.cancel-btn');
                
                if (closeBtn) {
                    closeBtn.addEventListener('click', () => {
                        dialog.close();
                        dialog.remove();
                    });
                }
                
                if (cancelBtn) {
                    cancelBtn.addEventListener('click', () => {
                        dialog.close();
                        dialog.remove();
                    });
                }
                
                const form = dialog.querySelector('#addMemberForm');
                if (form) {
                    form.addEventListener('submit', async (e) => {
                        e.preventDefault();
                        
                        const fatherButton = dialog.querySelector('.father-selector-btn span');
                        const fatherName = fatherButton && fatherButton.textContent !== '选择父亲...' ? fatherButton.textContent : '';
                        
                        const formData = {
                            name: document.getElementById('name')?.value || '',
                            gender: document.getElementById('gender')?.value || '',
                            generation: parseInt(document.getElementById('generation')?.value) || 0,
                            order_in_generation: parseInt(document.getElementById('order_in_generation')?.value) || 1,
                            father_name: fatherName,
                            birth_date: document.getElementById('birthday')?.value || '',
                            death_date: document.getElementById('deathday')?.value || '',
                            residence: document.getElementById('residence')?.value || '',
                            title: document.getElementById('title')?.value || '',
                            spouse: document.getElementById('spouse')?.value || '',
                            alive: document.getElementById('alive')?.checked || false,
                            biography: document.getElementById('biography')?.value || ''
                        };
                        
                        try {
                            const res = await fetch('/api/members', {
                                method: 'POST',
                                headers: {'Content-Type': 'application/json'},
                                body: JSON.stringify(formData)
                            });
                            
                            if (!res.ok) throw new Error('保存失败');
                            
                            alert('新增成功！');
                            dialog.close();
                            dialog.remove();
                            await loadMembers(searchInput.value);
                            await loadMaleMembers();
                            
                        } catch (error) {
                            alert('保存失败：' + error.message);
                        }
                    });
                }
            });
        }
    }

    // 父亲选择器组件（只在动态模式使用）
    function createFatherSelector(currentValue = '', onSelect) {
        if (!isDynamic) return document.createElement('div');
        
        const container = document.createElement('div');
        container.className = 'relative w-full';
        
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'father-selector-btn inline-flex items-center justify-between gap-2 whitespace-nowrap rounded-md text-sm transition-colors border border-gray-300 bg-white hover:bg-gray-50 h-9 px-4 py-2 w-full font-normal shadow-sm text-gray-700';
        button.innerHTML = `
            <span class="${currentValue ? 'text-gray-800' : 'text-gray-500'}">${currentValue || '选择父亲...'}</span>
            <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-chevrons-up-down ml-2 h-4 w-4 shrink-0 opacity-50 text-gray-500"><path d="m7 15 5 5 5-5"></path><path d="m7 9 5-5 5 5"></path></svg>
        `;
        
        const popover = document.createElement('div');
        popover.className = 'absolute z-50 mt-1 w-full bg-white text-gray-800 rounded-md border border-gray-200 shadow-lg outline-hidden hidden';
        popover.style.maxHeight = '320px';
        popover.style.overflow = 'hidden';
        
        let searchTimeout;
        
        function renderFatherList(searchTerm = '') {
            const filtered = maleMembers.filter(m => 
                m.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
                m.generation.toString().includes(searchTerm)
            );
            
            let html = '<div class="p-2 border-b border-gray-200 bg-gray-50"><div class="flex items-center px-3 border border-gray-300 rounded-md bg-white">' +
                '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-search mr-2 h-4 w-4 shrink-0 text-gray-500"><path d="m21 21-4.34-4.34"></path><circle cx="11" cy="11" r="8"></circle></svg>' +
                '<input type="text" class="flex h-9 w-full rounded-md bg-transparent py-2 text-sm outline-none placeholder:text-gray-400 border-none focus-visible:ring-0 px-0" placeholder="搜索姓名或世代..." id="father-search-input" autocomplete="off">' +
                '</div></div>' +
                '<div class="max-h-[220px] overflow-y-auto p-1 bg-white">';
            
            html += `<button class="father-option w-full text-left px-3 py-2 text-sm hover:bg-gray-100 rounded-md flex items-center gap-2 transition-colors ${currentValue === '' ? 'bg-gray-100' : ''}" data-value="">
                <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-check h-4 w-4 ${currentValue === '' ? 'opacity-100' : 'opacity-0'} flex-shrink-0 text-blue-600"><path d="M20 6 9 17l-5-5"></path></svg>
                <span>无</span>
            </button>`;
            
            filtered.forEach(m => {
                const isSelected = m.name === currentValue;
                html += `<button class="father-option w-full text-left px-3 py-2 text-sm hover:bg-gray-100 rounded-md flex items-center gap-2 transition-colors ${isSelected ? 'bg-gray-100' : ''}" data-value="${m.name}" data-id="${m.id}">
                    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-check h-4 w-4 ${isSelected ? 'opacity-100' : 'opacity-0'} flex-shrink-0 text-blue-600"><path d="M20 6 9 17l-5-5"></path></svg>
                    <span class="truncate">${m.name}<span class="text-gray-500 ml-1 text-xs">(第${m.generation}世)</span></span>
                </button>`;
            });
            
            html += '</div>';
            popover.innerHTML = html;
            
            const searchInput = popover.querySelector('#father-search-input');
            if (searchInput) {
                searchInput.value = searchTerm;
                searchInput.addEventListener('input', (e) => {
                    clearTimeout(searchTimeout);
                    searchTimeout = setTimeout(() => {
                        renderFatherList(e.target.value);
                    }, 300);
                });
                
                setTimeout(() => searchInput.focus(), 50);
            }
            
            popover.querySelectorAll('.father-option').forEach(btn => {
                btn.addEventListener('click', () => {
                    const value = btn.dataset.value;
                    const displayName = value || '选择父亲...';
                    const nameSpan = button.querySelector('span:first-child');
                    nameSpan.textContent = displayName;
                    nameSpan.className = value ? 'text-gray-800' : 'text-gray-500';
                    
                    if (onSelect) onSelect(value);
                    popover.classList.add('hidden');
                });
            });
        }
        
        button.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            const isHidden = popover.classList.contains('hidden');
            
            document.querySelectorAll('.father-popover').forEach(p => p.classList.add('hidden'));
            
            if (isHidden) {
                renderFatherList('');
                popover.classList.remove('hidden');
                
                const rect = button.getBoundingClientRect();
                popover.style.top = '100%';
                popover.style.left = '0';
                popover.style.right = '0';
            } else {
                popover.classList.add('hidden');
            }
        });
        
        document.addEventListener('click', (e) => {
            if (!container.contains(e.target)) {
                popover.classList.add('hidden');
            }
        });
        
        popover.classList.add('father-popover');
        container.appendChild(button);
        container.appendChild(popover);
        
        return container;
    }

    // 日期选择器组件
    function createDateSelector(id, label, defaultValue = '') {
        const container = document.createElement('div');
        container.className = 'grid grid-cols-4 items-center gap-4';
        
        const labelEl = document.createElement('label');
        labelEl.className = 'text-sm font-medium text-right text-gray-700';
        labelEl.htmlFor = id;
        labelEl.textContent = label;
        
        const inputWrapper = document.createElement('div');
        inputWrapper.className = 'col-span-3 relative';
        
        const input = document.createElement('input');
        input.type = 'date';
        input.id = id;
        input.className = 'flex h-9 w-full rounded-md border border-gray-300 bg-white px-3 py-1 text-base shadow-sm text-gray-800 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-blue-500 md:text-sm';
        
        const today = new Date();
        const yyyy = today.getFullYear();
        const mm = String(today.getMonth() + 1).padStart(2, '0');
        const dd = String(today.getDate()).padStart(2, '0');
        input.value = defaultValue || `${yyyy}-${mm}-${dd}`;
        
        inputWrapper.appendChild(input);
        
        container.appendChild(labelEl);
        container.appendChild(inputWrapper);
        
        return { container, input };
    }

    // 初始加载
    console.log('开始初始加载...');
    loadMembers();
    if (isDynamic) {
        loadMaleMembers();
    }
});