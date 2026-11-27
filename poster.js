(function (global) {
  'use strict';

  var SERIF_STACK = '"Songti SC", "STSong", "Noto Serif CJK SC", "Source Han Serif SC", "SimSun", serif';
  var SANS_STACK = '-apple-system, BlinkMacSystemFont, "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif';

  var imgCache = {};

  function loadLocalImage(src) {
    if (imgCache[src]) return imgCache[src];
    imgCache[src] = new Promise(function (resolve) {
      var img = new Image();
      img.onload = function () { resolve(img); };
      img.onerror = function () { resolve(null); };
      img.src = src;
    });
    return imgCache[src];
  }

  function drawRoundRect(ctx, x, y, w, h, r) {
    var rad = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.lineTo(x + w - rad, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
    ctx.lineTo(x + w, y + h - rad);
    ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
    ctx.lineTo(x + rad, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
    ctx.lineTo(x, y + rad);
    ctx.quadraticCurveTo(x, y, x + rad, y);
    ctx.closePath();
  }

  var NO_LINE_START_RE = /^[，。！？、；：”’」）〉》）】]/;

  function wrapLines(ctx, text, maxWidth) {
    var chars = String(text || '');
    var lines = [];
    var cur = '';
    for (var i = 0; i < chars.length; i += 1) {
      var ch = chars.charAt(i);
      if (ch === '\n') {
        lines.push(cur);
        cur = '';
        continue;
      }
      var test = cur + ch;
      if (ctx.measureText(test).width > maxWidth && cur.length > 0) {
        // 中文避头标点：行首禁落句末标点或闭合引号，连同前一汉字一并折入下一行
        if (NO_LINE_START_RE.test(ch) && cur.length > 1) {
          var carry = cur.charAt(cur.length - 1);
          lines.push(cur.slice(0, -1));
          cur = carry + ch;
        } else {
          lines.push(cur);
          cur = ch;
        }
      } else {
        cur = test;
      }
    }
    // 若末行仅剩 1 个汉字加标点，从上一行匀 1 字下来消除孤字
    if (cur) {
      if (lines.length > 0 && cur.replace(/[，。！？、；：“”‘’「」『』（）【】]/g, '').length === 1) {
        var prev = lines[lines.length - 1];
        if (prev.length > 2) {
          lines[lines.length - 1] = prev.slice(0, -1);
          cur = prev.charAt(prev.length - 1) + cur;
        }
      }
      lines.push(cur);
    }
    return lines;
  }

  function drawCoverImage(ctx, img, dx, dy, dw, dh, alignY) {
    if (!img || !img.naturalWidth) return;
    var iw = img.naturalWidth;
    var ih = img.naturalHeight;
    var targetRatio = dw / dh;
    var curRatio = iw / ih;
    var sx = 0;
    var sy = 0;
    var sw = iw;
    var sh = ih;
    if (curRatio > targetRatio) {
      sw = ih * targetRatio;
      sx = (iw - sw) * 0.5;
    } else {
      sh = iw / targetRatio;
      sy = (ih - sh) * (typeof alignY === 'number' ? alignY : 0.25);
    }
    ctx.drawImage(img, sx, sy, sw, sh, dx, dy, dw, dh);
  }

  function drawCinnabarSeal(ctx, x, y, size, sealText) {
    ctx.save();
    ctx.translate(x + size / 2, y + size / 2);
    ctx.rotate(-0.052);
    var half = size / 2;

    // 朱砂印底（略带缺角石刻折线轮廓，告别规整矩形与机械圆点）
    ctx.beginPath();
    ctx.moveTo(-half + 2, -half);
    ctx.lineTo(half - 4, -half + 1);
    ctx.lineTo(half, -half + 5);
    ctx.lineTo(half - 1, half - 2);
    ctx.lineTo(-half + 4, half);
    ctx.lineTo(-half, half - 3);
    ctx.closePath();
    ctx.fillStyle = 'rgba(156, 42, 31, 0.93)';
    ctx.fill();

    // 内置白文边栏与中央竖界格
    ctx.lineWidth = 2.4;
    ctx.strokeStyle = 'rgba(247, 236, 220, 0.86)';
    ctx.strokeRect(-half + 6, -half + 6, size - 12, size - 12);
    ctx.beginPath();
    ctx.lineWidth = 1.2;
    ctx.strokeStyle = 'rgba(247, 236, 220, 0.42)';
    ctx.moveTo(0, -half + 9);
    ctx.lineTo(0, half - 9);
    ctx.stroke();

    // 传统汉印右起竖排（右列 char0/char1，左列 char2/char3，纵向微拉长呈篆意）
    var t = String(sealText || '乱世将星');
    var stepX = size * 0.215;
    var stepY = size * 0.21;
    ctx.save();
    ctx.scale(0.9, 1.1);
    ctx.fillStyle = '#F7ECE0';
    ctx.font = '700 ' + Math.round(size * 0.33) + 'px ' + SERIF_STACK;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(t.charAt(0) || '将', stepX / 0.9, -stepY / 1.1);
    ctx.fillText(t.charAt(1) || '星', stepX / 0.9, stepY / 1.1);
    ctx.fillText(t.charAt(2) || '定', -stepX / 0.9, -stepY / 1.1);
    ctx.fillText(t.charAt(3) || '鼎', -stepX / 0.9, stepY / 1.1);
    ctx.restore();

    // 金石刀刻残边裂纹（斜向不规则三角形与细裂纹，确定性绘制）
    ctx.fillStyle = '#14110E';
    var chips = [
      [-0.50, -0.24, -0.39, -0.29, -0.46, -0.17],
      [0.34, -0.50, 0.44, -0.50, 0.39, -0.40],
      [0.50, 0.16, 0.41, 0.22, 0.49, 0.28],
      [-0.28, 0.50, -0.18, 0.43, -0.16, 0.50]
    ];
    for (var c = 0; c < chips.length; c += 1) {
      ctx.beginPath();
      ctx.moveTo(chips[c][0] * size, chips[c][1] * size);
      ctx.lineTo(chips[c][2] * size, chips[c][3] * size);
      ctx.lineTo(chips[c][4] * size, chips[c][5] * size);
      ctx.closePath();
      ctx.fill();
    }
    ctx.strokeStyle = 'rgba(20, 17, 14, 0.52)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(-0.36 * size, 0.12 * size);
    ctx.lineTo(-0.14 * size, 0.04 * size);
    ctx.moveTo(0.12 * size, -0.18 * size);
    ctx.lineTo(0.34 * size, -0.26 * size);
    ctx.stroke();

    ctx.restore();
  }

  function drawRadarPentagon(ctx, cx, cy, radius, stats, accentColor) {
    var keys = global.SANGUO_DATA.STAT_KEYS;
    var count = keys.length;
    var i, angle, r, px, py;

    // 三层刻度网
    var rings = [0.38, 0.68, 1.0];
    for (var rl = 0; rl < rings.length; rl += 1) {
      ctx.beginPath();
      for (i = 0; i < count; i += 1) {
        angle = -Math.PI / 2 + (Math.PI * 2 * i) / count;
        r = radius * rings[rl];
        px = cx + Math.cos(angle) * r;
        py = cy + Math.sin(angle) * r;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.strokeStyle = rl === 2 ? 'rgba(200, 155, 84, 0.42)' : 'rgba(200, 155, 84, 0.18)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }

    // 轴线
    for (i = 0; i < count; i += 1) {
      angle = -Math.PI / 2 + (Math.PI * 2 * i) / count;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + Math.cos(angle) * radius, cy + Math.sin(angle) * radius);
      ctx.strokeStyle = 'rgba(200, 155, 84, 0.2)';
      ctx.lineWidth = 1;
      ctx.stroke();
    }

    // 战力多边形
    ctx.beginPath();
    for (i = 0; i < count; i += 1) {
      angle = -Math.PI / 2 + (Math.PI * 2 * i) / count;
      var val = Math.max(25, Math.min(100, Number(stats[keys[i].key]) || 60)) / 100;
      r = radius * val;
      px = cx + Math.cos(angle) * r;
      py = cy + Math.sin(angle) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fillStyle = 'rgba(200, 155, 84, 0.26)';
    ctx.fill();
    ctx.strokeStyle = accentColor || '#E3BE7A';
    ctx.lineWidth = 2.6;
    ctx.stroke();

    // 顶点与文字标签
    for (i = 0; i < count; i += 1) {
      angle = -Math.PI / 2 + (Math.PI * 2 * i) / count;
      var vNum = Number(stats[keys[i].key]) || 60;
      r = radius * (Math.max(25, Math.min(100, vNum)) / 100);
      px = cx + Math.cos(angle) * r;
      py = cy + Math.sin(angle) * r;
      ctx.beginPath();
      ctx.arc(px, py, 4, 0, Math.PI * 2);
      ctx.fillStyle = '#F2D59B';
      ctx.fill();

      var lx = cx + Math.cos(angle) * (radius + 32);
      var ly = cy + Math.sin(angle) * (radius + 28);
      ctx.font = '600 20px ' + SANS_STACK;
      ctx.fillStyle = '#D5C8B3';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(keys[i].label + ' ' + vNum, lx, ly);
    }
  }

  // 图 1：3:4 个人《三国志》写实武将五维命格卷（900x1200）
  async function renderMainPoster(result) {
    var W = 900;
    var H = 1200;
    var canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    var ctx = canvas.getContext('2d');
    var hero = result.hero;
    var faction = result.faction;

    ctx.fillStyle = '#12100E';
    ctx.fillRect(0, 0, W, H);

    var portrait = await loadLocalImage(hero.image);
    if (portrait) {
      drawCoverImage(ctx, portrait, 0, 0, W, 740, 0.18);
    }

    // 顶部与底部多层渐隐融进 #12100E
    var topGrad = ctx.createLinearGradient(0, 0, 0, 170);
    topGrad.addColorStop(0, 'rgba(18, 16, 14, 0.88)');
    topGrad.addColorStop(1, 'rgba(18, 16, 14, 0)');
    ctx.fillStyle = topGrad;
    ctx.fillRect(0, 0, W, 170);

    var botGrad = ctx.createLinearGradient(0, 420, 0, 750);
    botGrad.addColorStop(0, 'rgba(18, 16, 14, 0)');
    botGrad.addColorStop(0.68, 'rgba(18, 16, 14, 0.86)');
    botGrad.addColorStop(1, '#12100E');
    ctx.fillStyle = botGrad;
    ctx.fillRect(0, 420, W, 340);

    // 顶部纪年栏
    ctx.fillStyle = '#C89B54';
    ctx.font = '600 22px ' + SANS_STACK;
    ctx.textAlign = 'left';
    ctx.fillText('建安风骨 · 三国本命将星录', 56, 58);

    ctx.fillStyle = 'rgba(237, 228, 211, 0.72)';
    ctx.font = '500 20px ' + SANS_STACK;
    ctx.textAlign = 'right';
    ctx.fillText('乱世契合度 ' + result.matchRate + '%', W - 56, 58);

    // 右上朱砂将印
    drawCinnabarSeal(ctx, W - 166, 94, 108, hero.sealText);

    // 阵营旗号与主名号
    drawRoundRect(ctx, 56, 536, 250, 42, 4);
    ctx.fillStyle = faction.tint;
    ctx.fill();
    ctx.strokeStyle = faction.color;
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.fillStyle = faction.color;
    ctx.font = '600 22px ' + SANS_STACK;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('【' + faction.short + '】' + hero.role, 72, 557);

    ctx.fillStyle = '#F5EDE0';
    ctx.font = '700 84px ' + SERIF_STACK;
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(hero.name, 54, 662);

    var nameW = ctx.measureText(hero.name).width;
    ctx.fillStyle = '#C89B54';
    ctx.font = '600 30px ' + SERIF_STACK;
    ctx.fillText('字' + hero.courtesy, 54 + nameW + 22, 656);

    // 历史镜像高光
    ctx.fillStyle = '#B8AA95';
    ctx.font = '500 22px ' + SANS_STACK;
    ctx.fillText(hero.moment, 56, 708);

    // 分隔金线
    ctx.beginPath();
    ctx.moveTo(56, 738);
    ctx.lineTo(W - 56, 738);
    ctx.strokeStyle = 'rgba(200, 155, 84, 0.28)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // 左侧：判词与本命金句；右侧：三国五维雷达盘（预留充足呼吸间距）
    ctx.fillStyle = '#E5D7BF';
    ctx.font = '600 24px ' + SERIF_STACK;
    var quoteLines = wrapLines(ctx, '「' + hero.quote + '」', 412);
    var qy = 786;
    for (var qi = 0; qi < quoteLines.length; qi += 1) {
      ctx.fillText(quoteLines[qi], 56, qy);
      qy += 37;
    }

    ctx.fillStyle = '#BDB09C';
    ctx.font = '400 21px ' + SANS_STACK;
    var verLines = wrapLines(ctx, hero.verdict, 408);
    var vy = qy + 14;
    for (var vi = 0; vi < Math.min(5, verLines.length); vi += 1) {
      ctx.fillText(verLines[vi], 56, vy);
      vy += 35;
    }

    // 标签条
    var tx = 56;
    var ty = 1054;
    for (var ti = 0; ti < hero.traits.length; ti += 1) {
      var label = hero.traits[ti];
      ctx.font = '600 20px ' + SANS_STACK;
      var tw = ctx.measureText(label).width + 28;
      drawRoundRect(ctx, tx, ty, tw, 38, 4);
      ctx.fillStyle = '#1E1914';
      ctx.fill();
      ctx.strokeStyle = 'rgba(200, 155, 84, 0.35)';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.fillStyle = '#DFC496';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, tx + 14, ty + 19);
      tx += tw + 12;
    }

    // 右侧五维图
    drawRadarPentagon(ctx, 722, 916, 94, result.stats, faction.color);

    // 底部角注
    ctx.fillStyle = '#191511';
    ctx.fillRect(0, 1122, W, 78);
    ctx.fillStyle = '#C89B54';
    ctx.font = '600 21px ' + SANS_STACK;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('生死知己：' + hero.ally.name + '   ·   宿命死敌：' + hero.rival.name, 56, 1161);

    ctx.fillStyle = '#8F8270';
    ctx.font = '500 19px ' + SANS_STACK;
    ctx.textAlign = 'right';
    ctx.fillText('小红书小工具 · 乱世将星录', W - 56, 1161);

    return canvas.toDataURL('image/jpeg', 0.9);
  }

  // 图 2：3:4 十三州宿命召集令（专供双图笔记第 2 张，撬动评论区认领接龙）
  async function renderBondPoster(result) {
    var W = 900;
    var H = 1200;
    var canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    var ctx = canvas.getContext('2d');
    var hero = result.hero;
    var heroesList = global.SANGUO_DATA.HEROES;

    var findHero = function (id) {
      for (var i = 0; i < heroesList.length; i += 1) {
        if (heroesList[i].id === id) return heroesList[i];
      }
      return hero;
    };
    var allyHero = findHero(hero.ally.id);
    var rivalHero = findHero(hero.rival.id);

    var bgMap = await loadLocalImage('./assets/ui/war-tent-stage.webp');
    ctx.fillStyle = '#0F0C07';
    ctx.fillRect(0, 0, W, H);
    if (bgMap) {
      ctx.save();
      ctx.globalAlpha = 0.34;
      drawCoverImage(ctx, bgMap, 0, 0, W, 560, 0.22);
      ctx.restore();
    }
    var fade = ctx.createLinearGradient(0, 200, 0, 560);
    fade.addColorStop(0, 'rgba(15, 12, 7, 0.15)');
    fade.addColorStop(1, '#0F0C07');
    ctx.fillStyle = fade;
    ctx.fillRect(0, 200, W, 370);

    // 标题区
    ctx.fillStyle = '#C89B54';
    ctx.font = '600 24px ' + SANS_STACK;
    ctx.textAlign = 'center';
    ctx.fillText('十三州英雄帖 · 宿命羁绊认领', W / 2, 78);

    ctx.fillStyle = '#F5EDE0';
    ctx.font = '700 54px ' + SERIF_STACK;
    ctx.fillText('我测出【' + hero.name + ' · 字' + hero.courtesy + '】', W / 2, 154);

    ctx.fillStyle = '#BFB19C';
    ctx.font = '500 25px ' + SANS_STACK;
    ctx.fillText('乱世独木难支，评论区寻找我的生死同袍与宿命对手', W / 2, 208);

    var drawBondBlock = async function (yTop, badge, badgeColor, targetHero, relation, calloutText) {
      drawRoundRect(ctx, 56, yTop, W - 112, 366, 8);
      ctx.fillStyle = '#1B1612';
      ctx.fill();
      ctx.strokeStyle = 'rgba(200, 155, 84, 0.3)';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      var pImg = await loadLocalImage(targetHero.image);
      if (pImg) {
        ctx.save();
        drawRoundRect(ctx, 84, yTop + 28, 232, 310, 6);
        ctx.clip();
        drawCoverImage(ctx, pImg, 84, yTop + 28, 232, 310, 0.2);
        ctx.restore();
      }

      drawRoundRect(ctx, 348, yTop + 34, 152, 40, 4);
      ctx.fillStyle = badgeColor;
      ctx.fill();
      ctx.fillStyle = '#F7EFE2';
      ctx.font = '600 21px ' + SANS_STACK;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(badge, 348 + 76, yTop + 54);

      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';
      ctx.fillStyle = '#C89B54';
      ctx.font = '500 22px ' + SANS_STACK;
      ctx.fillText(relation, 518, yTop + 62);

      ctx.fillStyle = '#F5EDE0';
      ctx.font = '700 52px ' + SERIF_STACK;
      ctx.fillText(targetHero.name, 348, yTop + 140);
      var nw = ctx.measureText(targetHero.name).width;
      ctx.fillStyle = '#C89B54';
      ctx.font = '600 26px ' + SERIF_STACK;
      ctx.fillText('字' + targetHero.courtesy, 348 + nw + 16, yTop + 136);

      ctx.fillStyle = '#A89B87';
      ctx.font = '500 21px ' + SANS_STACK;
      ctx.fillText('【' + global.SANGUO_DATA.FACTIONS[targetHero.faction].short + '】' + targetHero.role, 348, yTop + 182);

      ctx.fillStyle = '#E8DCC8';
      ctx.font = '500 22px ' + SERIF_STACK;
      var lines = wrapLines(ctx, '“' + calloutText + '”', 468);
      var ly = yTop + 238;
      for (var i = 0; i < Math.min(3, lines.length); i += 1) {
        ctx.fillText(lines[i], 348, ly);
        ly += 35;
      }
    };

    await drawBondBlock(258, '生死知己', '#3D7A5A', allyHero, hero.ally.rel, hero.ally.callout);
    await drawBondBlock(656, '一生宿敌', '#9E3B28', rivalHero, hero.rival.rel, hero.rival.callout);

    // 底部行动号召横幅
    drawRoundRect(ctx, 56, 1064, W - 112, 84, 6);
    ctx.fillStyle = '#261E15';
    ctx.fill();
    ctx.strokeStyle = '#C89B54';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.fillStyle = '#F2D59B';
    ctx.font = '600 25px ' + SANS_STACK;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('点笔记左下角同款小工具 · 7 道三国生死局测你的乱世真身', W / 2, 1106);

    return canvas.toDataURL('image/jpeg', 0.9);
  }

  global.SANGUO_POSTER = {
    loadLocalImage: loadLocalImage,
    renderMainPoster: renderMainPoster,
    renderBondPoster: renderBondPoster
  };
})(window);
