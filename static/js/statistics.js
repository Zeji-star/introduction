// 确保 DOM 完全加载后再执行
document.addEventListener('DOMContentLoaded', function() {
    // 检查 ECharts 是否可用
    if (typeof echarts === 'undefined') {
        console.error('ECharts 库未加载，请检查网络连接');
        // 显示错误信息到页面
        const charts = ['genderChart', 'aliveChart', 'generationChart', 'ageChart'];
        charts.forEach(chartId => {
            const container = document.getElementById(chartId);
            if (container) {
                container.innerHTML = '<div style="text-align: center; padding: 50px; color: #ef4444;">ECharts 库加载失败，请刷新页面重试</div>';
            }
        });
        return;
    }

    // 检测运行模式
    const isDynamic = window.location.protocol === 'http:' || window.location.protocol === 'https:';
    console.log('统计分析运行模式:', isDynamic ? '动态' : '静态');
    
    // 异步函数来处理数据加载
    async function loadAndRenderStats() {
        let stats = null;
        
        if (isDynamic) {
            // 动态模式：从 API 加载
            try {
                const res = await fetch('/api/statistics');
                if (!res.ok) throw new Error('网络响应失败');
                stats = await res.json();
            } catch (error) {
                console.error('加载统计数据失败:', error);
                showErrorMessage('无法从服务器加载数据');
                return;
            }
        } else {
            // 静态模式：从全局变量计算统计数据
            console.log('静态模式计算统计数据');
            
            // 检查是否有嵌入的数据
            if (!window.STATIC_DATA || !window.STATIC_DATA.members) {
                console.error('无法加载静态数据，请确保 data.js 文件已正确引入');
                showErrorMessage('无法加载静态数据文件');
                return;
            }
            
            const members = window.STATIC_DATA.members || [];
            
            // 计算各项统计数据
            const total = members.length;
            const male = members.filter(m => m.gender === '男').length;
            const female = members.filter(m => m.gender === '女').length;
            const alive = members.filter(m => m.alive === true).length;
            const dead = total - alive;
            
            // 计算世代分布
            const generationMap = new Map();
            members.forEach(m => {
                const gen = m.generation;
                generationMap.set(gen, (generationMap.get(gen) || 0) + 1);
            });
            
            const generation_distribution = Array.from(generationMap.entries())
                .map(([generation, count]) => ({ generation, count }))
                .sort((a, b) => a.generation - b.generation);
            
            // 计算年龄分布
            const age_groups = {
                '0-10': 0, '11-20': 0, '21-30': 0, '31-40': 0, '41-50': 0,
                '51-60': 0, '61-70': 0, '71-80': 0, '80+': 0
            };
            
            const currentYear = new Date().getFullYear();
            
            members.filter(m => m.alive === true).forEach(m => {
                if (m.birth_date) {
                    // 尝试提取年份
                    const nums = m.birth_date.match(/\d{4}/);
                    if (nums) {
                        const birthYear = parseInt(nums[0]);
                        const age = currentYear - birthYear;
                        
                        if (age <= 10) age_groups['0-10']++;
                        else if (age <= 20) age_groups['11-20']++;
                        else if (age <= 30) age_groups['21-30']++;
                        else if (age <= 40) age_groups['31-40']++;
                        else if (age <= 50) age_groups['41-50']++;
                        else if (age <= 60) age_groups['51-60']++;
                        else if (age <= 70) age_groups['61-70']++;
                        else if (age <= 80) age_groups['71-80']++;
                        else age_groups['80+']++;
                    }
                }
            });
            
            stats = {
                total,
                male,
                female,
                alive,
                dead,
                generation_distribution,
                age_distribution: age_groups
            };
            
            console.log('静态模式计算完成:', stats);
        }

        // 更新概览
        document.getElementById('statTotal').textContent = stats.total;
        document.getElementById('statMale').textContent = stats.male;
        document.getElementById('statFemale').textContent = stats.female;
        document.getElementById('statAlive').textContent = stats.alive;

        // 性别比例饼图
        const genderChart = echarts.init(document.getElementById('genderChart'));
        genderChart.setOption({
            tooltip: { trigger: 'item' },
            legend: { orient: 'horizontal', bottom: 10 },
            series: [{
                type: 'pie',
                radius: '60%',
                data: [
                    { value: stats.male, name: '男', itemStyle: { color: '#3b82f6' } },
                    { value: stats.female, name: '女', itemStyle: { color: '#ec4899' } }
                ],
                label: { show: true, formatter: '{b}: {d}%' }
            }]
        });

        // 在世状态饼图
        const aliveChart = echarts.init(document.getElementById('aliveChart'));
        aliveChart.setOption({
            tooltip: { trigger: 'item' },
            legend: { orient: 'horizontal', bottom: 10 },
            series: [{
                type: 'pie',
                radius: '60%',
                data: [
                    { value: stats.alive, name: '在世', itemStyle: { color: '#22c55e' } },
                    { value: stats.dead, name: '已故', itemStyle: { color: '#64748b' } }
                ],
                label: { show: true, formatter: '{b}: {d}%' }
            }]
        });

        // 世代分布柱状图
        const genChart = echarts.init(document.getElementById('generationChart'));
        const genData = stats.generation_distribution.sort((a,b) => a.generation - b.generation);
        genChart.setOption({
            tooltip: { trigger: 'axis' },
            xAxis: { type: 'category', data: genData.map(d => `第${d.generation}世`) },
            yAxis: { type: 'value' },
            series: [{ 
                type: 'bar', 
                data: genData.map(d => d.count), 
                itemStyle: { color: '#8884d8' },
                barWidth: '60%'
            }]
        });

        // 年龄分布柱状图
        const ageChart = echarts.init(document.getElementById('ageChart'));
        const ageGroups = stats.age_distribution;
        ageChart.setOption({
            tooltip: { trigger: 'axis' },
            xAxis: { 
                type: 'category', 
                data: Object.keys(ageGroups),
                axisLabel: { rotate: 45 }
            },
            yAxis: { type: 'value' },
            series: [{ 
                type: 'bar', 
                data: Object.values(ageGroups), 
                itemStyle: { color: '#82ca9d' },
                barWidth: '60%'
            }]
        });

        // 窗口大小变化时调整图表
        window.addEventListener('resize', () => {
            genderChart.resize();
            aliveChart.resize();
            genChart.resize();
            ageChart.resize();
        });
    }

    // 显示错误信息的辅助函数
    function showErrorMessage(message) {
        document.getElementById('statTotal').textContent = '?';
        document.getElementById('statMale').textContent = '?';
        document.getElementById('statFemale').textContent = '?';
        document.getElementById('statAlive').textContent = '?';
        
        const charts = ['genderChart', 'aliveChart', 'generationChart', 'ageChart'];
        charts.forEach(chartId => {
            const container = document.getElementById(chartId);
            if (container) {
                container.innerHTML = `<div style="text-align: center; padding: 50px; color: #ef4444;">${message}</div>`;
            }
        });
    }

    // 执行加载和渲染
    loadAndRenderStats();
});