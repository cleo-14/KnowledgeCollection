// 知识收藏夹应用 - 支持云端同步
class BookmarkApp {
    constructor() {
        this.bookmarks = [];
        this.currentPage = 'dashboard';
        this.currentMonth = new Date();
        this.filters = {
            status: 'all',
            groupBy: 'none',
            search: ''
        };
        
        // 云端同步配置
        this.cloudStorage = {
            // 使用免费的 JSONBin.io 服务
            apiUrl: 'https://api.jsonbin.io/v3/b',
            binId: null,
            apiKey: null
        };
        
        this.init();
    }

    // 初始化应用
    async init() {
        await this.loadData();
        this.bindEvents();
        this.renderDashboard();
        this.renderBookmarks();
        this.renderStatistics();
    }

    // 云端数据同步 - 保存到云端
    async saveToCloud() {
        try {
            const data = {
                bookmarks: this.bookmarks,
                filters: this.filters,
                currentMonth: this.currentMonth.getTime(),
                lastUpdated: new Date().toISOString()
            };

            // 如果没有binId，创建一个新的
            if (!this.cloudStorage.binId) {
                const response = await fetch(this.cloudStorage.apiUrl, {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        'X-Master-Key': this.cloudStorage.apiKey || '$2a$10$your_master_key_here'
                    },
                    body: JSON.stringify(data)
                });

                if (response.ok) {
                    const result = await response.json();
                    this.cloudStorage.binId = result.metadata.id;
                    localStorage.setItem('bookmarkApp_binId', this.cloudStorage.binId);
                }
            } else {
                // 更新现有的bin
                const response = await fetch(`${this.cloudStorage.apiUrl}/${this.cloudStorage.binId}`, {
                    method: 'PUT',
                    headers: {
                        'Content-Type': 'application/json',
                        'X-Master-Key': this.cloudStorage.apiKey || '$2a$10$your_master_key_here'
                    },
                    body: JSON.stringify(data)
                });

                if (!response.ok) {
                    throw new Error('云端保存失败');
                }
            }

            // 同时保存到本地作为备份
            this.saveToLocal();
            
        } catch (error) {
            console.error('云端保存失败:', error);
            // 如果云端保存失败，至少保存到本地
            this.saveToLocal();
            this.showNotification('云端同步失败，数据已保存到本地', 'warning');
        }
    }

    // 云端数据同步 - 从云端加载
    async loadFromCloud() {
        try {
            if (!this.cloudStorage.binId) {
                // 尝试从本地获取binId
                const savedBinId = localStorage.getItem('bookmarkApp_binId');
                if (savedBinId) {
                    this.cloudStorage.binId = savedBinId;
                } else {
                    // 没有云端数据，使用本地数据
                    return false;
                }
            }

            const response = await fetch(`${this.cloudStorage.apiUrl}/${this.cloudStorage.binId}/latest`, {
                headers: {
                    'X-Master-Key': this.cloudStorage.apiKey || '$2a$10$your_master_key_here'
                }
            });

            if (response.ok) {
                const result = await response.json();
                const data = result.record;
                
                this.bookmarks = data.bookmarks || [];
                this.filters = data.filters || { status: 'all', groupBy: 'none', search: '' };
                if (data.currentMonth) {
                    this.currentMonth = new Date(data.currentMonth);
                }
                
                // 同时更新本地备份
                this.saveToLocal();
                return true;
            }
        } catch (error) {
            console.error('云端加载失败:', error);
        }
        
        return false;
    }

    // 本地数据保存（作为备份）
    saveToLocal() {
        try {
            localStorage.setItem('bookmarkApp_data', JSON.stringify({
                bookmarks: this.bookmarks,
                filters: this.filters,
                currentMonth: this.currentMonth.getTime()
            }));
        } catch (error) {
            console.error('本地保存失败:', error);
        }
    }

    // 本地数据加载（作为备份）
    loadFromLocal() {
        try {
            const savedData = localStorage.getItem('bookmarkApp_data');
            if (savedData) {
                const data = JSON.parse(savedData);
                this.bookmarks = data.bookmarks || [];
                this.filters = data.filters || { status: 'all', groupBy: 'none', search: '' };
                if (data.currentMonth) {
                    this.currentMonth = new Date(data.currentMonth);
                }
                return true;
            }
        } catch (error) {
            console.error('本地加载失败:', error);
            this.bookmarks = [];
            this.filters = { status: 'all', groupBy: 'none', search: '' };
        }
        return false;
    }

    // 数据加载（优先云端，失败则使用本地）
    async loadData() {
        // 首先尝试从云端加载
        const cloudLoaded = await this.loadFromCloud();
        
        if (!cloudLoaded) {
            // 如果云端加载失败，使用本地数据
            this.loadFromLocal();
            this.showNotification('使用本地数据，云端同步失败', 'info');
        } else {
            this.showNotification('数据已从云端同步', 'success');
        }
    }

    // 数据保存（同时保存到云端和本地）
    async saveData() {
        await this.saveToCloud();
    }

    // 绑定事件
    bindEvents() {
        // 导航事件
        document.querySelectorAll('.nav-item').forEach(item => {
            item.addEventListener('click', (e) => {
                e.preventDefault();
                const page = item.dataset.page;
                this.switchPage(page);
            });
        });

        // 添加收藏事件
        document.getElementById('addBtn').addEventListener('click', () => {
            this.addBookmark();
        });

        // 搜索和筛选事件
        document.getElementById('searchInput').addEventListener('input', (e) => {
            this.filters.search = e.target.value;
            this.renderBookmarks();
        });

        // 状态筛选
        this.bindDropdownEvents('statusFilter', 'status');
        
        // 分组筛选
        this.bindDropdownEvents('groupByFilter', 'groupBy');

        // 模态框事件
        this.bindModalEvents();

        // 日历控制
        document.getElementById('prevMonth').addEventListener('click', () => {
            this.currentMonth.setMonth(this.currentMonth.getMonth() - 1);
            this.renderStatistics();
        });

        document.getElementById('nextMonth').addEventListener('click', () => {
            this.currentMonth.setMonth(this.currentMonth.getMonth() + 1);
            this.renderStatistics();
        });

        // 手动同步按钮（如果HTML中有的话）
        const syncBtn = document.getElementById('syncBtn');
        if (syncBtn) {
            syncBtn.addEventListener('click', () => {
                this.manualSync();
            });
        }
    }

    // 手动同步
    async manualSync() {
        this.showNotification('正在同步数据...', 'info');
        await this.saveData();
        this.showNotification('数据同步完成！', 'success');
    }

    // 绑定下拉菜单事件
    bindDropdownEvents(prefix, filterKey) {
        const button = document.getElementById(`${prefix}Button`);
        const dropdown = document.getElementById(`${prefix}Dropdown`);
        const text = document.getElementById(`${prefix}Text`);

        button.addEventListener('click', () => {
            dropdown.classList.toggle('show');
            button.classList.toggle('active');
        });

        dropdown.addEventListener('click', (e) => {
            if (e.target.classList.contains('select-option')) {
                const value = e.target.dataset.value;
                this.filters[filterKey] = value;
                text.textContent = e.target.textContent;
                dropdown.classList.remove('show');
                button.classList.remove('active');
                this.renderBookmarks();
            }
        });

        // 点击外部关闭下拉菜单
        document.addEventListener('click', (e) => {
            if (!button.contains(e.target) && !dropdown.contains(e.target)) {
                dropdown.classList.remove('show');
                button.classList.remove('active');
            }
        });
    }

    // 绑定模态框事件
    bindModalEvents() {
        const modal = document.getElementById('bookmarkModal');
        const closeBtn = modal.querySelector('.close');
        const form = document.getElementById('editForm');

        // 关闭模态框
        closeBtn.addEventListener('click', () => {
            this.closeModal();
        });

        // 点击模态框外部关闭
        modal.addEventListener('click', (e) => {
            if (e.target === modal) {
                this.closeModal();
            }
        });

        // 表单提交
        form.addEventListener('submit', (e) => {
            e.preventDefault();
            this.saveBookmark();
        });

        // 编辑状态下拉
        this.bindEditDropdownEvents();
    }

    // 绑定编辑模态框的下拉事件
    bindEditDropdownEvents() {
        const button = document.getElementById('editStatusButton');
        const dropdown = document.getElementById('editStatusDropdown');
        const text = document.getElementById('editStatusText');

        button.addEventListener('click', () => {
            dropdown.classList.toggle('show');
            button.classList.toggle('active');
        });

        dropdown.addEventListener('click', (e) => {
            if (e.target.classList.contains('select-option')) {
                const value = e.target.dataset.value;
                text.textContent = e.target.textContent;
                dropdown.classList.remove('show');
                button.classList.remove('active');
            }
        });
    }

    // 切换页面
    switchPage(page) {
        // 更新导航状态
        document.querySelectorAll('.nav-item').forEach(item => {
            item.classList.remove('active');
        });
        document.querySelector(`[data-page="${page}"]`).classList.add('active');

        // 更新页面显示
        document.querySelectorAll('.page').forEach(p => {
            p.classList.remove('active');
        });
        document.getElementById(page).classList.add('active');

        this.currentPage = page;

        // 根据页面更新内容
        if (page === 'dashboard') {
            this.renderDashboard();
        } else if (page === 'bookmarks') {
            this.renderBookmarks();
        } else if (page === 'statistics') {
            this.renderStatistics();
        }
    }

    // 添加收藏
    async addBookmark() {
        const url = document.getElementById('urlInput').value.trim();
        const title = document.getElementById('titleInput').value.trim();
        const tags = document.getElementById('tagsInput').value.trim();

        if (!url) {
            alert('请输入链接地址');
            return;
        }

        // 验证URL格式
        try {
            new URL(url);
        } catch {
            alert('请输入有效的链接地址');
            return;
        }

        const bookmark = {
            id: Date.now().toString(),
            url: url,
            title: title || this.extractTitleFromUrl(url),
            description: '',
            tags: tags ? tags.split(',').map(tag => tag.trim()).filter(tag => tag) : [],
            status: 'unread',
            readTime: 0,
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString()
        };

        this.bookmarks.unshift(bookmark);
        await this.saveData();
        this.renderDashboard();
        this.renderBookmarks();

        // 清空输入框
        document.getElementById('urlInput').value = '';
        document.getElementById('titleInput').value = '';
        document.getElementById('tagsInput').value = '';

        // 显示成功消息
        this.showNotification('收藏添加成功！');
    }

    // 从URL提取标题
    extractTitleFromUrl(url) {
        try {
            const urlObj = new URL(url);
            return urlObj.hostname;
        } catch {
            return '未知标题';
        }
    }

    // 编辑收藏
    editBookmark(id) {
        const bookmark = this.bookmarks.find(b => b.id === id);
        if (!bookmark) return;

        // 填充表单
        document.getElementById('editTitle').value = bookmark.title;
        document.getElementById('editUrl').value = bookmark.url;
        document.getElementById('editDescription').value = bookmark.description || '';
        document.getElementById('editTags').value = bookmark.tags.join(', ');
        document.getElementById('editReadTime').value = bookmark.readTime || 0;
        
        // 设置状态
        const statusText = document.getElementById('editStatusText');
        const statusMap = {
            'unread': '未读',
            'reading': '阅读中',
            'completed': '已完成'
        };
        statusText.textContent = statusMap[bookmark.status] || '未读';

        // 存储当前编辑的ID
        this.editingId = id;

        // 显示模态框
        document.getElementById('bookmarkModal').style.display = 'block';
        document.body.classList.add('modal-open');
    }

    // 保存编辑的收藏
    async saveBookmark() {
        if (!this.editingId) return;

        const bookmark = this.bookmarks.find(b => b.id === this.editingId);
        if (!bookmark) return;

        // 更新数据
        bookmark.title = document.getElementById('editTitle').value.trim();
        bookmark.url = document.getElementById('editUrl').value.trim();
        bookmark.description = document.getElementById('editDescription').value.trim();
        bookmark.tags = document.getElementById('editTags').value.split(',').map(tag => tag.trim()).filter(tag => tag);
        bookmark.readTime = parseInt(document.getElementById('editReadTime').value) || 0;
        bookmark.status = this.getSelectedStatus();
        bookmark.updatedAt = new Date().toISOString();

        await this.saveData();
        this.renderDashboard();
        this.renderBookmarks();
        this.closeModal();

        this.showNotification('收藏更新成功！');
    }

    // 获取选中的状态
    getSelectedStatus() {
        const statusText = document.getElementById('editStatusText').textContent;
        const statusMap = {
            '未读': 'unread',
            '阅读中': 'reading',
            '已完成': 'completed'
        };
        return statusMap[statusText] || 'unread';
    }

    // 删除收藏
    async deleteBookmark(id) {
        if (confirm('确定要删除这个收藏吗？')) {
            this.bookmarks = this.bookmarks.filter(b => b.id !== id);
            await this.saveData();
            this.renderDashboard();
            this.renderBookmarks();
            this.showNotification('收藏删除成功！');
        }
    }

    // 关闭模态框
    closeModal() {
        document.getElementById('bookmarkModal').style.display = 'none';
        document.body.classList.remove('modal-open');
        this.editingId = null;
    }

    // 渲染仪表盘
    renderDashboard() {
        const now = new Date();
        const weekStart = new Date(now.getFullYear(), now.getMonth(), now.getDate() - now.getDay());
        const weekEnd = new Date(weekStart.getTime() + 6 * 24 * 60 * 60 * 1000);

        // 本周新增
        const weekAdded = this.bookmarks.filter(b => {
            const created = new Date(b.createdAt);
            return created >= weekStart && created <= weekEnd;
        }).length;

        // 本周已读
        const weekRead = this.bookmarks.filter(b => {
            const updated = new Date(b.updatedAt);
            return b.status === 'completed' && updated >= weekStart && updated <= weekEnd;
        }).length;

        // 阅读完成率
        const totalCompleted = this.bookmarks.filter(b => b.status === 'completed').length;
        const readRate = this.bookmarks.length > 0 ? Math.round((totalCompleted / this.bookmarks.length) * 100) : 0;

        // 平均阅读时长
        const totalReadTime = this.bookmarks.reduce((sum, b) => sum + (b.readTime || 0), 0);
        const avgReadTime = this.bookmarks.length > 0 ? Math.round(totalReadTime / this.bookmarks.length) : 0;

        // 更新统计
        document.getElementById('totalAdded').textContent = weekAdded;
        document.getElementById('totalRead').textContent = weekRead;
        document.getElementById('readRate').textContent = readRate + '%';
        document.getElementById('avgReadTime').textContent = avgReadTime;

        // 渲染最近收藏
        this.renderRecentBookmarks();
    }

    // 渲染最近收藏
    renderRecentBookmarks() {
        const container = document.getElementById('recentBookmarks');
        const recent = this.bookmarks.slice(0, 5);

        if (recent.length === 0) {
            container.innerHTML = `
                <div class="empty-state">
                    <i class="fas fa-bookmark"></i>
                    <p>还没有收藏任何文章</p>
                    <p>在顶部输入框中添加您的第一个收藏吧！</p>
                </div>
            `;
            return;
        }

        container.innerHTML = recent.map(bookmark => this.createBookmarkHTML(bookmark)).join('');
    }

    // 渲染收藏列表
    renderBookmarks() {
        let filteredBookmarks = this.filterBookmarks();
        
        // 分组显示
        if (this.filters.groupBy !== 'none') {
            this.renderGroupedBookmarks(filteredBookmarks);
        } else {
            this.renderSimpleBookmarks(filteredBookmarks);
        }

        // 更新结果计数
        document.getElementById('resultsCount').textContent = `共 ${filteredBookmarks.length} 个收藏`;
    }

    // 筛选收藏
    filterBookmarks() {
        return this.bookmarks.filter(bookmark => {
            // 状态筛选
            if (this.filters.status !== 'all' && bookmark.status !== this.filters.status) {
                return false;
            }

            // 搜索筛选
            if (this.filters.search) {
                const searchTerm = this.filters.search.toLowerCase();
                const titleMatch = bookmark.title.toLowerCase().includes(searchTerm);
                const tagMatch = bookmark.tags.some(tag => tag.toLowerCase().includes(searchTerm));
                if (!titleMatch && !tagMatch) {
                    return false;
                }
            }

            return true;
        });
    }

    // 渲染分组收藏
    renderGroupedBookmarks(bookmarks) {
        const container = document.getElementById('bookmarksList');
        
        if (bookmarks.length === 0) {
            container.innerHTML = `
                <div class="empty-state">
                    <i class="fas fa-search"></i>
                    <p>没有找到匹配的收藏</p>
                    <p>尝试调整筛选条件或搜索关键词</p>
                </div>
            `;
            return;
        }

        let grouped = {};
        
        if (this.filters.groupBy === 'date') {
            // 按日期分组
            bookmarks.forEach(bookmark => {
                const date = new Date(bookmark.createdAt);
                const dateKey = date.toLocaleDateString('zh-CN');
                if (!grouped[dateKey]) {
                    grouped[dateKey] = [];
                }
                grouped[dateKey].push(bookmark);
            });
        } else if (this.filters.groupBy === 'tags') {
            // 按标签分组
            bookmarks.forEach(bookmark => {
                if (bookmark.tags.length === 0) {
                    const key = '无标签';
                    if (!grouped[key]) {
                        grouped[key] = [];
                    }
                    grouped[key].push(bookmark);
                } else {
                    bookmark.tags.forEach(tag => {
                        if (!grouped[tag]) {
                            grouped[tag] = [];
                        }
                        grouped[tag].push(bookmark);
                    });
                }
            });
        }

        container.innerHTML = Object.entries(grouped).map(([groupName, groupBookmarks]) => `
            <div class="bookmark-group">
                <div class="group-header">
                    <h3>${groupName}</h3>
                    <span class="group-count">${groupBookmarks.length}</span>
                </div>
                <div class="group-content">
                    ${groupBookmarks.map(bookmark => this.createBookmarkHTML(bookmark)).join('')}
                </div>
            </div>
        `).join('');
    }

    // 渲染简单收藏列表
    renderSimpleBookmarks(bookmarks) {
        const container = document.getElementById('bookmarksList');
        
        if (bookmarks.length === 0) {
            container.innerHTML = `
                <div class="empty-state">
                    <i class="fas fa-search"></i>
                    <p>没有找到匹配的收藏</p>
                    <p>尝试调整筛选条件或搜索关键词</p>
                </div>
            `;
            return;
        }

        container.innerHTML = bookmarks.map(bookmark => this.createBookmarkHTML(bookmark)).join('');
    }

    // 创建收藏HTML
    createBookmarkHTML(bookmark) {
        const statusMap = {
            'unread': { text: '未读', class: 'status-unread' },
            'reading': { text: '阅读中', class: 'status-reading' },
            'completed': { text: '已完成', class: 'status-completed' }
        };

        const status = statusMap[bookmark.status];
        const createdAt = new Date(bookmark.createdAt).toLocaleDateString('zh-CN');
        const readTimeText = bookmark.readTime > 0 ? `${bookmark.readTime}分钟` : '未记录';

        return `
            <div class="bookmark-item">
                <div class="bookmark-header">
                    <a href="${bookmark.url}" target="_blank" class="bookmark-title">${bookmark.title}</a>
                    <span class="bookmark-status ${status.class}">${status.text}</span>
                </div>
                <div class="bookmark-meta">
                    <span>${createdAt}</span>
                    <span>阅读时长: ${readTimeText}</span>
                </div>
                ${bookmark.description ? `<p>${bookmark.description}</p>` : ''}
                ${bookmark.tags.length > 0 ? `
                    <div class="bookmark-tags">
                        ${bookmark.tags.map(tag => `<span class="bookmark-tag">${tag}</span>`).join('')}
                    </div>
                ` : ''}
                <div class="bookmark-actions">
                    <button class="btn btn-primary" onclick="app.editBookmark('${bookmark.id}')">
                        <i class="fas fa-edit"></i> 编辑
                    </button>
                    <button class="btn btn-secondary" onclick="window.open('${bookmark.url}', '_blank')">
                        <i class="fas fa-external-link-alt"></i> 打开
                    </button>
                    <button class="btn btn-danger" onclick="app.deleteBookmark('${bookmark.id}')">
                        <i class="fas fa-trash"></i> 删除
                    </button>
                </div>
            </div>
        `;
    }

    // 渲染统计页面
    renderStatistics() {
        this.renderCalendar();
        this.renderCharts();
    }

    // 渲染日历
    renderCalendar() {
        const calendar = document.getElementById('calendar');
        const currentMonthText = document.getElementById('currentMonth');
        
        const year = this.currentMonth.getFullYear();
        const month = this.currentMonth.getMonth();
        
        currentMonthText.textContent = `${year}年${month + 1}月`;

        const firstDay = new Date(year, month, 1);
        const lastDay = new Date(year, month + 1, 0);
        const startDate = new Date(firstDay);
        startDate.setDate(startDate.getDate() - firstDay.getDay());

        let calendarHTML = '';
        let currentDate = new Date(startDate);

        for (let week = 0; week < 6; week++) {
            for (let day = 0; day < 7; day++) {
                const isCurrentMonth = currentDate.getMonth() === month;
                const dayNumber = currentDate.getDate();
                
                // 计算当天的阅读活动
                const dayActivity = this.getDayActivity(currentDate);
                
                let dayClass = 'calendar-day';
                if (!isCurrentMonth) {
                    dayClass += ' empty';
                } else if (dayActivity > 0) {
                    dayClass += ` level-${Math.min(dayActivity, 4)}`;
                }

                calendarHTML += `<div class="${dayClass}">${dayNumber}</div>`;
                
                currentDate.setDate(currentDate.getDate() + 1);
            }
        }

        calendar.innerHTML = calendarHTML;
    }

    // 获取某天的活动强度
    getDayActivity(date) {
        const startOfDay = new Date(date.getFullYear(), date.getMonth(), date.getDate());
        const endOfDay = new Date(startOfDay.getTime() + 24 * 60 * 60 * 1000);

        return this.bookmarks.filter(bookmark => {
            const created = new Date(bookmark.createdAt);
            const updated = new Date(bookmark.updatedAt);
            return (created >= startOfDay && created < endOfDay) || 
                   (updated >= startOfDay && updated < endOfDay);
        }).length;
    }

    // 渲染图表
    renderCharts() {
        this.renderWeeklyChart();
        this.renderTagsChart();
    }

    // 渲染周趋势图表
    renderWeeklyChart() {
        const canvas = document.getElementById('weeklyChart');
        const ctx = canvas.getContext('2d');
        
        // 获取本周数据
        const now = new Date();
        const weekStart = new Date(now.getFullYear(), now.getMonth(), now.getDate() - now.getDay());
        const weekData = [];

        for (let i = 0; i < 7; i++) {
            const date = new Date(weekStart.getTime() + i * 24 * 60 * 60 * 1000);
            weekData.push({
                date: date.toLocaleDateString('zh-CN', { weekday: 'short' }),
                count: this.getDayActivity(date)
            });
        }

        // 简单的柱状图
        const maxCount = Math.max(...weekData.map(d => d.count));
        const barWidth = canvas.width / weekData.length;
        
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        
        weekData.forEach((data, index) => {
            const barHeight = maxCount > 0 ? (data.count / maxCount) * canvas.height * 0.8 : 0;
            const x = index * barWidth;
            const y = canvas.height - barHeight;
            
            ctx.fillStyle = '#3b82f6';
            ctx.fillRect(x + 5, y, barWidth - 10, barHeight);
            
            ctx.fillStyle = '#64748b';
            ctx.font = '12px Arial';
            ctx.textAlign = 'center';
            ctx.fillText(data.count.toString(), x + barWidth / 2, canvas.height - 5);
        });
    }

    // 渲染标签分布图表
    renderTagsChart() {
        const canvas = document.getElementById('tagsChart');
        const ctx = canvas.getContext('2d');
        
        // 统计标签
        const tagCounts = {};
        this.bookmarks.forEach(bookmark => {
            bookmark.tags.forEach(tag => {
                tagCounts[tag] = (tagCounts[tag] || 0) + 1;
            });
        });

        const sortedTags = Object.entries(tagCounts)
            .sort((a, b) => b[1] - a[1])
            .slice(0, 5);

        if (sortedTags.length === 0) {
            ctx.fillStyle = '#64748b';
            ctx.font = '14px Arial';
            ctx.textAlign = 'center';
            ctx.fillText('暂无标签数据', canvas.width / 2, canvas.height / 2);
            return;
        }

        const maxCount = Math.max(...sortedTags.map(([tag, count]) => count));
        const barHeight = canvas.height / sortedTags.length;
        
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        
        sortedTags.forEach(([tag, count], index) => {
            const barWidth = maxCount > 0 ? (count / maxCount) * canvas.width * 0.8 : 0;
            const y = index * barHeight;
            
            ctx.fillStyle = '#10b981';
            ctx.fillRect(0, y + 5, barWidth, barHeight - 10);
            
            ctx.fillStyle = '#64748b';
            ctx.font = '12px Arial';
            ctx.textAlign = 'left';
            ctx.fillText(tag, barWidth + 10, y + barHeight / 2 + 4);
            ctx.fillText(`(${count})`, barWidth + 10, y + barHeight / 2 + 18);
        });
    }

    // 显示通知
    showNotification(message, type = 'success') {
        // 创建通知元素
        const notification = document.createElement('div');
        const bgColor = type === 'success' ? '#10b981' : 
                       type === 'warning' ? '#f59e0b' : 
                       type === 'error' ? '#ef4444' : '#3b82f6';
        
        notification.style.cssText = `
            position: fixed;
            top: 20px;
            right: 20px;
            background: ${bgColor};
            color: white;
            padding: 12px 20px;
            border-radius: 8px;
            box-shadow: 0 4px 12px rgba(0, 0, 0, 0.15);
            z-index: 10000;
            transform: translateX(100%);
            transition: transform 0.3s ease;
            max-width: 300px;
            word-wrap: break-word;
        `;
        notification.textContent = message;
        
        document.body.appendChild(notification);
        
        // 显示动画
        setTimeout(() => {
            notification.style.transform = 'translateX(0)';
        }, 100);
        
        // 自动隐藏
        setTimeout(() => {
            notification.style.transform = 'translateX(100%)';
            setTimeout(() => {
                if (document.body.contains(notification)) {
                    document.body.removeChild(notification);
                }
            }, 300);
        }, 4000);
    }
}

// 初始化应用
const app = new BookmarkApp(); 