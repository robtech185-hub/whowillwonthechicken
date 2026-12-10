/* صور الشخصيات حسب اسم القالب (نفس الخريطة المستخدمة في applySkin) */
window.SKIN_IMG = {
  red:"image/lion.png", green:"image/tiger.png", gold:"image/cock.png",
  red1:"image/ox.png", green1:"image/sheep.png", gold1:"image/spider.png",
  red2:"image/elephant.png", green2:"image/cheetah.png", gold2:"image/wolf.png",
  gold3:"image/bear.png", gold4:"image/snake.png", gold5:"image/monster.png"
};
window.skinImg = function(k){ return (window.SKIN_IMG && SKIN_IMG[k]) || "image/lion.png"; };
