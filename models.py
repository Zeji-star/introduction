from flask_sqlalchemy import SQLAlchemy
from datetime import datetime
import re
import pandas as pd

db = SQLAlchemy()


class Member(db.Model):
    __tablename__ = 'members'
    id = db.Column(db.Integer, primary_key=True)
    name = db.Column(db.String(50), nullable=False)
    generation = db.Column(db.Integer, nullable=False)
    order_in_generation = db.Column(db.Integer, default=1)
    gender = db.Column(db.Enum('男', '女'), nullable=False)
    spouse = db.Column(db.String(50), default='')  # 配偶姓名
    birth_date = db.Column(db.String(50))
    death_date = db.Column(db.String(50))
    alive = db.Column(db.Boolean, default=True)
    residence = db.Column(db.String(100))
    title = db.Column(db.String(100))
    biography = db.Column(db.Text, default='')
    created_at = db.Column(db.DateTime, default=datetime.utcnow)
    updated_at = db.Column(db.DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    def format_date(self, date_str):
        """格式化日期为 YYYY年MM月DD日"""
        if date_str is None or date_str == '':
            return '-'

        if hasattr(pd, 'isna') and pd.isna(date_str):
            return '-'

        date_str = str(date_str).strip()
        if not date_str or date_str == 'nan' or date_str == 'None':
            return '-'

        # 尝试匹配各种日期格式
        patterns = [
            (r'^(\d{4})-(\d{1,2})-(\d{1,2})$', '{0}年{1:0>2d}月{2:0>2d}日'),
            (r'^(\d{4})\.(\d{1,2})\.(\d{1,2})$', '{0}年{1:0>2d}月{2:0>2d}日'),
            (r'^(\d{4})/(\d{1,2})/(\d{1,2})$', '{0}年{1:0>2d}月{2:0>2d}日'),
            (r'^(\d{4})年(\d{1,2})月(\d{1,2})日$', '{0}年{1:0>2d}月{2:0>2d}日'),
            (r'^(\d{4})年(\d{1,2})月$', '{0}年{1:0>2d}月'),
            (r'^(\d{4})$', '{0}年'),
        ]

        for pattern, format_str in patterns:
            match = re.match(pattern, date_str)
            if match:
                groups = match.groups()
                if len(groups) == 3:
                    year, month, day = int(groups[0]), int(groups[1]), int(groups[2])
                    return format_str.format(year, month, day)
                elif len(groups) == 2:
                    year, month = int(groups[0]), int(groups[1])
                    return format_str.format(year, month)
                elif len(groups) == 1:
                    year = int(groups[0])
                    return format_str.format(year)

        # 尝试作为数字处理（Excel导出的日期数字）
        try:
            if date_str.replace('.', '').replace('-', '').isdigit():
                try:
                    date_num = float(date_str)
                    if date_num > 10000:
                        from datetime import datetime, timedelta
                        excel_start = datetime(1899, 12, 30)
                        date_obj = excel_start + timedelta(days=date_num)
                        return date_obj.strftime('%Y年%m月%d日')
                except:
                    pass
        except:
            pass

        return date_str

    def to_dict(self):
        # 获取父亲姓名 - 只查找标准格式的关系
        father_name = ''
        father_rel = Relationship.query.filter_by(
            type='parenthood',
            person2_id=self.id,
            role1='father'
        ).first()
        if father_rel:
            father = Member.query.get(father_rel.person1_id)
            if father:
                father_name = father.name

        # 格式化日期
        formatted_birth = self.format_date(self.birth_date)
        formatted_death = self.format_date(self.death_date)

        # 格式化创建和更新时间
        created_at_str = ''
        if self.created_at:
            created_at_str = self.created_at.strftime('%Y年%m月%d日 %H:%M:%S')

        updated_at_str = ''
        if self.updated_at:
            updated_at_str = self.updated_at.strftime('%Y年%m月%d日 %H:%M:%S')

        return {
            'id': self.id,
            'name': self.name,
            'generation': self.generation,
            'order_in_generation': self.order_in_generation,
            'gender': self.gender,
            'spouse': self.spouse or '',
            'father_name': father_name,
            'birth_date': formatted_birth,
            'death_date': formatted_death,
            'alive': self.alive,
            'residence': self.residence or '',
            'title': self.title or '',
            'biography': self.biography or '',
            'created_at': created_at_str,
            'updated_at': updated_at_str
        }


class Relationship(db.Model):
    __tablename__ = 'relationships'
    id = db.Column(db.Integer, primary_key=True)
    type = db.Column(db.Enum('marriage', 'parenthood', 'sibling'), nullable=False)
    person1_id = db.Column(db.Integer, db.ForeignKey('members.id'))
    person2_id = db.Column(db.Integer, db.ForeignKey('members.id'))
    role1 = db.Column(db.String(20))
    role2 = db.Column(db.String(20))
    start_date = db.Column(db.String(20))
    end_date = db.Column(db.String(20))
    custody = db.Column(db.Enum('father', 'mother', 'both', 'none'), default='both')
    extra_data = db.Column(db.JSON)

    def to_dict(self):
        return {
            'id': self.id,
            'type': self.type,
            'person1_id': self.person1_id,
            'person2_id': self.person2_id,
            'role1': self.role1,
            'role2': self.role2,
            'start_date': self.start_date,
            'end_date': self.end_date,
            'custody': self.custody,
            'extra_data': self.extra_data
        }