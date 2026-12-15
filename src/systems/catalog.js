import { ABILITIES, EVOLUTIONS } from '../config/constants.js';

const evolutions = {
  flame: '青焰穿过一排敌人，也能点燃导火索、融开冰墙。',
  sword: '挥出更宽的剑弧，斩断远处的藤蔓和吊绳。',
  ice: '吹出更宽的寒风，把怪物和水面冻成冰。',
  hammer: '重锤落地，敲平木桩，砸开重甲箱。',
};

export const WORKSHOP = [
  { id: 'puffs', name: '第四口噗噗气', cost: 12, currency: 'coins', limit: 1,
    desc: '给气囊缝一片云朵，空中就能多漂一次。', iconKey: 'kirby_puff' },
  { id: 'hearts', name: '心心上限 +1', cost: 8, currency: 'coins', limit: 2,
    desc: '用星星币添一颗心，最多带着七颗心出发。', iconKey: 'prop_maxim_tomato' },
  ...ABILITIES.map(id => ({
    id, name: EVOLUTIONS[id], cost: 1, currency: 'scrolls', limit: 1,
    desc: evolutions[id], tier2Name: EVOLUTIONS[id], iconKey: 'kirby_' + id,
  })),
];

export const CARDS = [
  ['card_kirby_classic', '噗噗星之卡比·乘星出发', 28, '晨风一到，口袋里的星星就开始催着出门。'],
  ['card_flame_dragon', '青焰飞龙·烈火冲锋', 13, '小飞龙打了个喷嚏，一路的灯笼都亮了起来。'],
  ['card_star_sword', '星光大剑·虹光勇者', 13, '剑尖挑起一缕晨光，给山谷搭了一座彩虹。'],
  ['card_frost_crown', '暴风雪王冠·极光冰晶', 13, '王冠上的雪花一转身，整片湖就成了溜冰场。'],
  ['card_titan_hammer', '星陨重锤·满贯一击', 13, '咚的一声，藏在石头里的星星滚了一地。'],
  ['card_boss_tree', '贪吃巨树长老·果园守卫', 9, '长老把最甜的一只果子留给了最后归家的小鸟。'],
  ['card_boss_penguin', '发条魔术企鹅·冰晶礼帽', 7, '帽里蹦出一串冰晶兔子，鞠躬时还叮当响。'],
  ['card_boss_king', '星锤大王·梦魇星冠', 4, '大王散场后亲自扫地，把散落的星屑分给了夜班卫兵。'],
].map(([id, name, weight, story], index) => ({ id, name, weight, rare: index >= 5, story }));

export const LORE = [
  ['enemy_waddle', '栗帽散步仔', '戴着栗壳帽在果园巡路。从上方踩它可以弹起，还能回满噗噗气。'],
  ['enemy_bronto', '花铃嗡嗡蜂', '它追着花香忽高忽低。等它飞到同一高度，再吐出星弹。'],
  ['enemy_ember', '烛芯火团团', '它把尾巴当小夜灯。吸入后按 ↓ 吞下可复制烈焰，用来点亮火炬、融化冰墙。'],
  ['enemy_knight', '叶鞘小剑士', '它每天用落叶磨剑。吸入后按 ↓ 吞下可复制宝剑，割断吊绳和藤蔓。'],
  ['enemy_chilly', '雪铃绒绒灵', '铃一摇，呼出的白气就结霜。吸入后按 ↓ 吞下可复制寒冰，把水面和怪物冻住。'],
  ['enemy_bonkers', '榛果敲敲匠', '它听敲击声挑榛果。吸入后按 ↓ 吞下可复制巨锤，敲下木桩、砸开重甲箱。'],
  ['boss_tree_p1', '贪吃巨树长老', '树冠里藏着亮粉反制星。等粉星飞近，从上方踩中，就能弹起并回满噗噗气。'],
  ['boss_penguin', '发条魔术企鹅', '礼帽开演前，地面会标出光柱的位置。躲开光柱，吸入亮粉反制星后再按 J 吐回去。'],
  ['boss_airship', '蒸汽齿轮飞艇舰长', '舰长把亮粉反制星当信号弹。等粉星飞到身侧，在空中再按一次跳跃就能反弹。'],
  ['boss_king_p1', '星锤大王', '大王的最后一轮会把地板换成浮台。站稳后吸入亮粉反制星，再按 J 吐出贯通粉星。'],
].map(([spriteKey, name, text]) => ({ spriteKey, name, text }));
