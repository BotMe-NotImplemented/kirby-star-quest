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
  ['card_kirby_classic', '星之卡比·乘星出发', 28, '晨风一到，口袋里的星星就开始催着出门。'],
  ['card_flame_dragon', '青焰飞龙·烈火冲锋', 13, '小飞龙打了个喷嚏，一路的灯笼都亮了起来。'],
  ['card_star_sword', '星光大剑·虹光勇者', 13, '剑尖挑起一缕晨光，给山谷搭了一座彩虹。'],
  ['card_frost_crown', '暴风雪王冠·极光冰晶', 13, '王冠上的雪花一转身，整片湖就成了溜冰场。'],
  ['card_titan_hammer', '星陨重锤·满贯一击', 13, '咚的一声，藏在石头里的星星滚了一地。'],
  ['card_boss_tree', '贪吃巨树长老·果园守卫', 9, '长老把最甜的一只果子留给了最后归家的小鸟。'],
  ['card_boss_penguin', '发条魔术企鹅·冰晶礼帽', 7, '帽里蹦出一串冰晶兔子，鞠躬时还叮当响。'],
  ['card_boss_king', '星锤大王·梦魇星冠', 4, '大王散场后亲自扫地，把散落的星屑分给了夜班卫兵。'],
].map(([id, name, weight, story], index) => ({ id, name, weight, rare: index >= 5, story }));

export const LORE = [
  ['enemy_waddle', '瓦豆鲁迪', '噗噗噗大陆最勤快的小居民。按 U 吸入口中再按 J 可吐出贯通力十足的星星弹，从上方踩它也能回满噗噗气。'],
  ['enemy_bronto', '噗噗飞翼怪', '扇着粉色小翅膀在林间高低起伏。抓准它滑翔到同一高度时按 U 吸入，或用空中招式迎击。'],
  ['enemy_ember', '烈焰波波', '全身跳动着暖融融的火苗。按 U 吸入即可自动变身「烈焰」，点按火球、长按喷火柱、滑铲突进还能融冰点火。'],
  ['enemy_knight', '宝剑骑士瓦豆', '披着翡翠面甲巡逻的小剑士。按 U 吸入自动变身「宝剑」，地面三连斩、空中旋风剑轮与下劈弹跳样样精通。'],
  ['enemy_chilly', '寒冰雪人彭彭', '围着冰晶领巾呼出白霜的小雪人。按 U 吸入自动变身「寒冰」，急冻冰息能把怪物和水面冻住，还能滑冰突刺。'],
  ['enemy_bonkers', '星锤力士', '扛着大星锤镇守要道的重装力士。按 U 吸入自动变身「巨锤」，跃起纵转大车轮或长按蓄力打出爆炎满贯锤！'],
  ['boss_tree_p1', '贪吃巨树长老', '树冠里会吐出亮粉反制星。踩击反弹或按 U 吸入粉星再按 J 发射超级粉星，看准提示破除护盾！'],
  ['boss_penguin', '发条魔术企鹅', '魔术礼帽闪光时可踩帽破防，点亮聚光灯机关还能中断大招，抓准亮粉反制星按 U 吸入再按 J 反击。'],
  ['boss_airship', '蒸汽齿轮飞艇舰长', '高空巡航的装甲飞艇。利用甲板防空星炮轰击船腹舱门，或踩着亮粉反制星腾空连跳追击！'],
  ['boss_king_p1', '星锤大王', '终局王座的宿敌。点亮星座封印球破除护盾，在浮台决战中用多变招式与超级粉星一举定胜负！'],
].map(([spriteKey, name, text]) => ({ spriteKey, name, text }));
