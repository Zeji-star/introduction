import os
import pandas as pd
import json
from flask import Flask, render_template, request, jsonify, send_file
from flask_cors import CORS
from models import db, Member, Relationship
from datetime import datetime, timedelta

app = Flask(__name__)
app.config['SQLALCHEMY_DATABASE_URI'] = 'sqlite:///family.db'
app.config['SQLALCHEMY_TRACK_MODIFICATIONS'] = False
app.config['UPLOAD_FOLDER'] = 'uploads'
CORS(app)
db.init_app(app)

# 创建数据表
with app.app_context():
    db.create_all()


# ---------- 页面路由 ----------
@app.route('/')
def index():
    return render_template('members.html')  # 首页显示宗族起源页

@app.route('/origin')
def origin():
    return render_template('origin.html')

@app.route('/members')
def members():
    return render_template('members.html')

@app.route('/tree')
def tree():
    return render_template('tree.html')

@app.route('/timeline')
def timeline():
    return render_template('timeline.html')

@app.route('/statistics')
def statistics():
    return render_template('statistics.html')

@app.route('/biography')
def biography():
    return render_template('biography.html')

@app.route('/picture')
def picture():
    return render_template('picture.html')


@app.route('/epilogue')
def epilogue():
    return render_template('epilogue.html')


# 保留原有的路由作为别名（可选）
@app.route('/family-tree')
def members_alias():
    return render_template('members.html')


@app.route('/family-tree/graph')
def graph():
    return render_template('tree.html')


# ---------- API ----------
# 成员列表（支持搜索和分页）
@app.route('/api/members', methods=['GET'])
def get_members():
    page = request.args.get('page', 1, type=int)
    per_page = request.args.get('per_page', 20, type=int)
    search = request.args.get('search', '')
    query = Member.query
    if search:
        query = query.filter(Member.name.contains(search))
    pagination = query.paginate(page=page, per_page=per_page, error_out=False)
    members = [m.to_dict() for m in pagination.items]
    return jsonify({
        'items': members,
        'total': pagination.total,
        'page': page,
        'per_page': per_page,
        'pages': pagination.pages
    })


@app.route('/api/members/<int:id>', methods=['GET'])
def get_member(id):
    member = Member.query.get_or_404(id)
    return jsonify(member.to_dict())


@app.route('/api/members', methods=['POST'])
def add_member():
    data = request.json
    member = Member(**data)
    db.session.add(member)
    db.session.commit()
    return jsonify(member.to_dict()), 201


@app.route('/api/members/<int:id>', methods=['PUT'])
def update_member(id):
    member = Member.query.get_or_404(id)
    data = request.json
    for key, value in data.items():
        setattr(member, key, value)
    db.session.commit()
    return jsonify(member.to_dict())


@app.route('/api/members/<int:id>', methods=['DELETE'])
def delete_member(id):
    member = Member.query.get_or_404(id)
    db.session.delete(member)
    db.session.commit()
    return '', 204


# 批量删除
@app.route('/api/members/batch', methods=['DELETE'])
def delete_members_batch():
    ids = request.json.get('ids', [])
    if not ids:
        return jsonify({'error': 'No ids provided'}), 400
    Member.query.filter(Member.id.in_(ids)).delete(synchronize_session=False)
    db.session.commit()
    return jsonify({'message': f'Deleted {len(ids)} members'})


# 批量导入
@app.route('/api/import', methods=['POST'])
def import_members():
    try:
        if 'file' not in request.files:
            return jsonify({'error': '没有上传文件'}), 400

        file = request.files['file']
        if file.filename == '':
            return jsonify({'error': '文件名为空'}), 400

        # 检查文件扩展名
        allowed_extensions = {'.xlsx', '.xls', '.csv'}
        file_ext = os.path.splitext(file.filename)[1].lower()
        if file_ext not in allowed_extensions:
            return jsonify({'error': f'不支持的文件格式：{file_ext}，请上传Excel或CSV文件'}), 400

        # 读取文件
        try:
            if file_ext in ['.xlsx', '.xls']:
                df = pd.read_excel(file)
            else:
                # 尝试不同编码读取CSV
                try:
                    file.seek(0)
                    df = pd.read_csv(file, encoding='utf-8-sig')
                except:
                    file.seek(0)
                    df = pd.read_csv(file, encoding='gbk')
        except Exception as e:
            return jsonify({'error': f'文件解析失败：{str(e)}'}), 400

        # 打印列名用于调试
        print("Excel列名:", df.columns.tolist())
        print("前几行数据:", df.head(10).to_dict('records'))

        # 检查必要字段
        required_columns = ['姓名', '世代', '性别']
        missing_columns = [col for col in required_columns if col not in df.columns]
        if missing_columns:
            return jsonify({'error': f'缺少必要字段：{", ".join(missing_columns)}'}), 400

        # 数据清洗和验证
        success_count = 0
        errors = []

        # 先收集所有要导入的成员数据，不立即保存
        members_to_import = []

        # 获取所有现有成员，用于查找父亲
        existing_members = {m.name: m.id for m in Member.query.all()}
        print("现有成员:", existing_members)

        for idx, row in df.iterrows():
            try:
                # 验证必要字段
                name = str(row.get('姓名', '')).strip()
                if not name or pd.isna(name) or name == '':
                    errors.append(f"第 {idx + 2} 行：姓名为空")
                    continue

                try:
                    gen_val = row.get('世代')
                    if pd.isna(gen_val):
                        errors.append(f"第 {idx + 2} 行：世代不能为空")
                        continue
                    generation = int(float(gen_val))
                    if generation <= 0:
                        errors.append(f"第 {idx + 2} 行：世代必须为正整数")
                        continue
                except (ValueError, TypeError):
                    errors.append(f"第 {idx + 2} 行：世代格式错误")
                    continue

                gender = str(row.get('性别', '')).strip()
                if gender not in ['男', '女']:
                    errors.append(f"第 {idx + 2} 行：性别必须是'男'或'女'")
                    continue

                # 处理排行
                try:
                    order_val = row.get('排行', 1)
                    order = 1 if pd.isna(order_val) else int(float(order_val))
                except:
                    order = 1

                # 处理在世状态
                alive_val = row.get('在世', '是')
                if pd.isna(alive_val):
                    alive = True
                else:
                    alive_str = str(alive_val).strip()
                    alive = alive_str in ['是', 'true', 'True', '1', '是', 'Yes', 'yes', '在世', '活着']

                # 处理日期字段
                birth = ''
                if pd.notna(row.get('生辰')):
                    birth_val = row.get('生辰')
                    if isinstance(birth_val, (pd.Timestamp, datetime)):
                        birth = birth_val.strftime('%Y年%m月%d日')
                    elif isinstance(birth_val, (int, float)):
                        # 处理Excel数字日期
                        try:
                            excel_start = datetime(1899, 12, 30)
                            date_obj = excel_start + timedelta(days=float(birth_val))
                            birth = date_obj.strftime('%Y年%m月%d日')
                        except:
                            birth = str(birth_val)
                    else:
                        birth = str(birth_val).strip()

                death = ''
                if pd.notna(row.get('卒年')):
                    death_val = row.get('卒年')
                    if isinstance(death_val, (pd.Timestamp, datetime)):
                        death = death_val.strftime('%Y年%m月%d日')
                    elif isinstance(death_val, (int, float)):
                        # 处理Excel数字日期
                        try:
                            excel_start = datetime(1899, 12, 30)
                            date_obj = excel_start + timedelta(days=float(death_val))
                            death = date_obj.strftime('%Y年%m月%d日')
                        except:
                            death = str(death_val)
                    else:
                        death = str(death_val).strip()

                # 处理其他字段
                residence = str(row.get('居住地', '')).strip() if pd.notna(row.get('居住地')) else ''
                title = str(row.get('官职', '')).strip() if pd.notna(row.get('官职')) else ''
                biography = str(row.get('生平事迹', '')).strip() if pd.notna(row.get('生平事迹')) else ''

                # 处理配偶
                spouse = ''
                if pd.notna(row.get('配偶')):
                    spouse = str(row.get('配偶')).strip()

                # 处理父亲
                father_name = ''
                if pd.notna(row.get('父亲')):
                    father_name = str(row.get('父亲')).strip()
                    if father_name in ['', '-', '无', 'null', 'None']:
                        father_name = ''

                # 收集要导入的成员数据
                members_to_import.append({
                    'row_num': idx + 2,
                    'name': name,
                    'generation': generation,
                    'order_in_generation': order,
                    'gender': gender,
                    'spouse': spouse,
                    'birth_date': birth,
                    'death_date': death,
                    'alive': alive,
                    'residence': residence,
                    'title': title,
                    'biography': biography,
                    'father_name': father_name
                })

                success_count += 1

            except Exception as e:
                errors.append(f"第 {idx + 2} 行：处理失败 - {str(e)}")
                import traceback
                traceback.print_exc()
                continue

        # 按世代排序，确保父节点先于子节点创建
        members_to_import.sort(key=lambda x: x['generation'])

        print("排序后的导入数据:", [(m['name'], m['generation'], m['father_name']) for m in members_to_import])

        # 创建成员并建立关系
        created_members = []  # 保存已创建的成员信息
        relationship_count = 0
        relationship_errors = []

        # 第一次遍历：创建所有成员，并保存每个成员的完整信息
        for member_data in members_to_import:
            try:
                # 创建成员
                member = Member(
                    name=member_data['name'],
                    generation=member_data['generation'],
                    order_in_generation=member_data['order_in_generation'],
                    gender=member_data['gender'],
                    spouse=member_data['spouse'],
                    birth_date=member_data['birth_date'],
                    death_date=member_data['death_date'],
                    alive=member_data['alive'],
                    residence=member_data['residence'],
                    title=member_data['title'],
                    biography=member_data['biography']
                )

                db.session.add(member)
                db.session.flush()  # 获取ID但不提交

                # 保存成员的完整信息，包括原始的父亲姓名和性别
                created_members.append({
                    'id': member.id,
                    'name': member.name,
                    'generation': member.generation,
                    'gender': member_data['gender'],  # 保存性别
                    'original_father_name': member_data['father_name']  # 保存原始的父亲姓名
                })

                print(
                    f"创建成员: {member.name}(ID:{member.id}, 世代:{member.generation}, 性别:{member_data['gender']}, 父亲:{member_data['father_name']})")

            except Exception as e:
                errors.append(f"创建成员 {member_data['name']} 失败: {str(e)}")
                db.session.rollback()
                import traceback
                traceback.print_exc()
                continue

        # 提交所有成员
        try:
            db.session.commit()
            print("所有成员提交成功")
        except Exception as e:
            db.session.rollback()
            return jsonify({'error': f'保存数据失败：{str(e)}'}), 500

        # 建立父子关系
        # 创建姓名到ID的映射（包括新创建的成员和现有成员）
        name_to_id = {}
        for m in created_members:
            name_to_id[m['name']] = m['id']
        # 添加现有成员
        name_to_id.update(existing_members)

        print("姓名到ID映射:", name_to_id)

        # 删除这些成员可能存在的旧关系（避免冲突）
        all_imported_ids = [m['id'] for m in created_members]
        if all_imported_ids:
            Relationship.query.filter(
                (Relationship.person1_id.in_(all_imported_ids)) |
                (Relationship.person2_id.in_(all_imported_ids))
            ).delete(synchronize_session=False)
            db.session.commit()
            print("已删除可能存在的旧关系")

        # 第二次遍历：建立父子关系，使用每个成员原始的父亲姓名
        for member_info in created_members:
            try:
                father_name = member_info['original_father_name']
                if father_name and father_name not in ['', '-', '无', 'null', 'None']:
                    # 查找父亲ID
                    father_id = name_to_id.get(father_name)

                    if father_id:
                        child_id = member_info['id']

                        # 验证世代关系
                        father_gen = None
                        # 先在新成员中找
                        father_in_new = next((m for m in created_members if m['id'] == father_id), None)
                        if father_in_new:
                            father_gen = father_in_new['generation']
                        else:
                            # 在现有成员中找
                            father = Member.query.get(father_id)
                            if father:
                                father_gen = father.generation

                        child_gen = member_info['generation']

                        if father_gen and father_gen < child_gen:
                            # 创建父子关系，使用保存的性别
                            rel = Relationship(
                                type='parenthood',
                                person1_id=father_id,
                                person2_id=child_id,
                                role1='father',
                                role2='son' if member_info['gender'] == '男' else 'daughter'
                            )
                            db.session.add(rel)
                            relationship_count += 1
                            print(f"创建关系: {father_name}({father_gen}世) -> {member_info['name']}({child_gen}世)")
                        else:
                            relationship_errors.append(
                                f"成员 {member_info['name']}：父亲 {father_name} 的世代({father_gen}) 必须小于子世代({child_gen})"
                            )
                    else:
                        relationship_errors.append(f"找不到父亲：{father_name}（成员：{member_info['name']}）")

            except Exception as e:
                relationship_errors.append(f"建立关系失败（成员：{member_info['name']}）：{str(e)}")
                import traceback
                traceback.print_exc()

        # 提交关系
        try:
            db.session.commit()
            print(f"成功创建 {relationship_count} 条关系")
        except Exception as e:
            db.session.rollback()
            print(f"提交关系失败: {str(e)}")
            import traceback
            traceback.print_exc()

        # 返回成功响应
        response_data = {
            'success': success_count,
            'errors': errors + relationship_errors,
            'relationships_created': relationship_count,
            'total': len(df)
        }

        print("导入完成:", response_data)
        # 在 import_members 函数的末尾，返回响应之前添加
        try:
            # 导出数据到 JSON 和 JS 文件
            members = Member.query.all()
            relationships = Relationship.query.all()
            export_data = {
                'members': [m.to_dict() for m in members],
                'relationships': [r.to_dict() for r in relationships]
            }

            # 创建 data 目录
            os.makedirs('data', exist_ok=True)

            # 导出 JSON 文件
            json_path = os.path.join('data', 'export.json')
            with open(json_path, 'w', encoding='utf-8') as f:
                json.dump(export_data, f, ensure_ascii=False, indent=2)

            # 导出 JS 文件（放在根目录）
            js_path = os.path.join('data.js')
            with open(js_path, 'w', encoding='utf-8') as f:
                f.write('// 自动生成的家族数据文件\n')
                f.write('// 请勿手动修改，通过 /api/export 重新生成\n\n')
                f.write('const FAMILY_DATA = ')
                json.dump(export_data, f, ensure_ascii=False, indent=2)
                f.write(';\n')

            print(f"静态JSON文件已更新: {json_path}")
            print(f"静态JS文件已更新: {js_path}")

        except Exception as e:
            print(f"导出文件失败: {e}")

        return jsonify(response_data)

    except Exception as e:
        print(f"导入失败：{str(e)}")
        import traceback
        traceback.print_exc()
        return jsonify({'error': f'服务器错误：{str(e)}'}), 500


# 导出模板
@app.route('/api/import/template', methods=['GET'])
def download_template():
    template_path = 'static/template.xlsx'
    if not os.path.exists(template_path):
        # 生成一个完整的模板文件，包含所有字段
        df = pd.DataFrame(columns=[
            '姓名', '世代', '排行', '性别', '父亲', '配偶',
            '生辰', '卒年', '在世', '居住地', '官职', '生平事迹'
        ])

        # 添加示例数据行
        example_data = [
            ['王占源', 1, 1, '男', '', '陈氏', '', '', '是', '', '', ''],
            ['王余坤', 2, 1, '男', '王占源', '程氏', '', '', '是', '', '', ''],
            ['王庆荣', 3, 1, '男', '王余坤', '', '1918-10-08', '', '灌云县黄舍村', '', '否', '长房'],
            ['王庆举', 3, 2, '男', '王余坤', '任俊英', '1929-09-29', '', '灌云县黄舍村', '', '否', ''],
            ['王祖林', 4, 3, '男', '王庆举', '邓大妹', '1964-08-26', '', '灌云县黄舍村', '', '是', ''],
            ['王梦婷', 5, 1, '女', '王祖林', '徐日彬', '', '', '苏州青湖丽苑', '', '是', ''],
            ['王泽基', 5, 2, '男', '王祖林', '', '1998-09-23', '', '灌云县黄舍村', '', '是', '']
        ]

        for row in example_data:
            df.loc[len(df)] = row

        df.to_excel(template_path, index=False)

    return send_file(
        template_path,
        as_attachment=True,
        download_name='族谱成员导入模板.xlsx',
        mimetype='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    )


# 导出数据（静态 JSON 和 JS，用于只读模式）
@app.route('/api/export', methods=['GET'])
def export_data():
    members = Member.query.all()
    relationships = Relationship.query.all()

    # 准备数据
    data = {
        'members': [m.to_dict() for m in members],
        'relationships': [r.to_dict() for r in relationships]
    }

    # 创建 data 目录
    os.makedirs('data', exist_ok=True)

    # 导出 JSON 文件（用于动态模式）
    json_path = os.path.join('data', 'export.json')
    with open(json_path, 'w', encoding='utf-8') as f:
        json.dump(data, f, ensure_ascii=False, indent=2)

    # 导出 JS 文件（用于静态模式）- 放在根目录
    js_path = os.path.join('data.js')
    with open(js_path, 'w', encoding='utf-8') as f:
        f.write('// 自动生成的家族数据文件\n')
        f.write('// 请勿手动修改，通过 /api/export 重新生成\n\n')
        f.write('const FAMILY_DATA = ')
        json.dump(data, f, ensure_ascii=False, indent=2)
        f.write(';\n')

    print(f"静态JSON文件已更新: {json_path}")
    print(f"静态JS文件已更新: {js_path}")

    return send_file(json_path, as_attachment=True, download_name='export.json')

# 获取族谱树数据（基于父子关系）
@app.route('/api/tree', methods=['GET'])
def get_tree():
    try:
        members = {m.id: m for m in Member.query.all()}
        relationships = Relationship.query.filter_by(type='parenthood').all()

        # 构建父子映射
        children_map = {}
        for rel in relationships:
            # 确定 parent 和 child
            if rel.role1 in ['father', 'mother'] and rel.role2 in ['son', 'daughter']:
                parent_id = rel.person1_id
                child_id = rel.person2_id
            elif rel.role2 in ['father', 'mother'] and rel.role1 in ['son', 'daughter']:
                parent_id = rel.person2_id
                child_id = rel.person1_id
            else:
                continue
            if parent_id not in children_map:
                children_map[parent_id] = []
            children_map[parent_id].append(child_id)

        # 找出所有作为子女出现的ID
        all_child_ids = set()
        for rel in relationships:
            if rel.role1 in ['son', 'daughter']:
                all_child_ids.add(rel.person1_id)
            if rel.role2 in ['son', 'daughter']:
                all_child_ids.add(rel.person2_id)

        # 根节点是没有作为子女出现的成员
        root_ids = [mid for mid in members if mid not in all_child_ids]

        def build_tree(node_id):
            m = members.get(node_id)
            if not m:
                return None
            node = {
                'id': m.id,
                'name': m.name,
                'generation': m.generation,
                'gender': m.gender,
                'title': m.title,
                'children': []
            }
            for child_id in children_map.get(node_id, []):
                child_node = build_tree(child_id)
                if child_node:
                    node['children'].append(child_node)
            return node

        tree = []
        for rid in root_ids:
            node = build_tree(rid)
            if node:
                tree.append(node)

        return jsonify(tree)
    except Exception as e:
        print("Error in /api/tree:", str(e))
        import traceback
        traceback.print_exc()
        return jsonify([]), 200


# 获取所有关系
@app.route('/api/relationships', methods=['GET'])
def get_relationships():
    rel_type = request.args.get('type')
    query = Relationship.query
    if rel_type:
        query = query.filter_by(type=rel_type)
    relationships = query.all()
    return jsonify([r.to_dict() for r in relationships])


# 统计数据接口
@app.route('/api/statistics', methods=['GET'])
def get_statistics():
    total = Member.query.count()
    male = Member.query.filter_by(gender='男').count()
    female = Member.query.filter_by(gender='女').count()
    alive = Member.query.filter_by(alive=True).count()
    dead = total - alive

    # 世代分布
    gen_counts = db.session.query(Member.generation, db.func.count()).group_by(Member.generation).all()
    gen_dist = [{'generation': g, 'count': c} for g, c in gen_counts]

    # 年龄分布（粗略按在世且有生日计算）
    age_groups = {
        '0-10': 0, '11-20': 0, '21-30': 0, '31-40': 0, '41-50': 0,
        '51-60': 0, '61-70': 0, '71-80': 0, '80+': 0
    }
    import re
    from datetime import datetime
    current_year = datetime.now().year
    for m in Member.query.filter_by(alive=True).all():
        if m.birth_date:
            # 尝试提取年份
            nums = re.findall(r'\d+', m.birth_date)
            if nums:
                birth_year = int(nums[0])
                age = current_year - birth_year
                if age <= 10:
                    age_groups['0-10'] += 1
                elif age <= 20:
                    age_groups['11-20'] += 1
                elif age <= 30:
                    age_groups['21-30'] += 1
                elif age <= 40:
                    age_groups['31-40'] += 1
                elif age <= 50:
                    age_groups['41-50'] += 1
                elif age <= 60:
                    age_groups['51-60'] += 1
                elif age <= 70:
                    age_groups['61-70'] += 1
                elif age <= 80:
                    age_groups['71-80'] += 1
                else:
                    age_groups['80+'] += 1

    return jsonify({
        'total': total,
        'male': male,
        'female': female,
        'alive': alive,
        'dead': dead,
        'generation_distribution': gen_dist,
        'age_distribution': age_groups
    })

@app.route('/api/images/folders', methods=['GET'])
def get_image_folders():
    """获取 images 目录下的所有文件夹"""
    images_path = os.path.join(app.static_folder, 'images')
    folders = []

    if os.path.exists(images_path):
        for item in os.listdir(images_path):
            item_path = os.path.join(images_path, item)
            if os.path.isdir(item_path):
                # 检查文件夹内是否有图片
                files = os.listdir(item_path)
                if any(f.endswith(('.jpg', '.jpeg', '.png', '.gif')) for f in files):
                    folders.append(item)

    return jsonify(folders)

def export_static_files():
    """应用启动时导出静态文件"""
    with app.app_context():
        try:
            members = Member.query.all()
            relationships = Relationship.query.all()
            data = {
                'members': [m.to_dict() for m in members],
                'relationships': [r.to_dict() for r in relationships]
            }

            # 创建 data 目录
            os.makedirs('data', exist_ok=True)

            # 导出 JSON 文件
            json_path = os.path.join('data', 'export.json')
            with open(json_path, 'w', encoding='utf-8') as f:
                json.dump(data, f, ensure_ascii=False, indent=2)

            # 导出 JS 文件（放在根目录）
            js_path = os.path.join('data.js')
            with open(js_path, 'w', encoding='utf-8') as f:
                f.write('// 自动生成的家族数据文件\n')
                f.write('// 请勿手动修改，通过 /api/export 重新生成\n\n')
                f.write('const FAMILY_DATA = ')
                json.dump(data, f, ensure_ascii=False, indent=2)
                f.write(';\n')

            print(f"启动时导出成功: {json_path}")
            print(f"启动时导出成功: {js_path}")
            print(f"导出 {len(members)} 条成员, {len(relationships)} 条关系")

        except Exception as e:
            print(f"启动时导出失败: {e}")


# 在 if __name__ == '__main__': 之前调用
with app.app_context():
    export_static_files()

if __name__ == '__main__':
    app.run(debug=True)