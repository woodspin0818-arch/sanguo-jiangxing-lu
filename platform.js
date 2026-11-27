(function (global) {
  'use strict';

  var STORAGE_MIN_VER = 9460;
  var ALBUM_MIN_VER = 9420;
  var WINDOW_MIN_VER = 9490;
  var COMMENT_MIN_VER = 9490;
  var HAPTIC_MIN_VER = 9500;
  var GYRO_MIN_VER = 9500;
  var SHARE_MIN_VER = 9530;

  var memoryStore = {};
  var cachedBuildVer = null;
  var storagePersistent = false;
  var gyroListener = null;
  var gyroActive = false;

  function getMiniTool() {
    var xhs = global.xhs;
    return xhs && xhs.miniTool ? xhs.miniTool : null;
  }

  function parseClientVer(buildVersion) {
    return Math.floor((Number(buildVersion) || 0) / 1000);
  }

  function readSyncBuildVer() {
    var xhs = global.xhs;
    var env = xhs && xhs.launchOptions && xhs.launchOptions.miniToolEnv;
    return Number(env && env.buildVersion) || 0;
  }

  async function getClientVersion() {
    if (cachedBuildVer !== null) return cachedBuildVer;
    var syncVer = readSyncBuildVer();
    if (syncVer) {
      cachedBuildVer = parseClientVer(syncVer);
      return cachedBuildVer;
    }
    var mt = getMiniTool();
    if (!mt || typeof mt.getLaunchOptions !== 'function') {
      cachedBuildVer = 0;
      return 0;
    }
    try {
      var opts = await mt.getLaunchOptions();
      var raw = opts && opts.miniToolEnv && opts.miniToolEnv.buildVersion;
      cachedBuildVer = parseClientVer(raw);
      return cachedBuildVer;
    } catch (err) {
      cachedBuildVer = 0;
      return 0;
    }
  }

  function readLaunchSnapshot() {
    try {
      var xhs = global.xhs;
      var info = xhs && xhs.launchOptions && xhs.launchOptions.miniToolSnapshotInfo;
      if (!info) return null;
      return typeof info === 'string' ? JSON.parse(info) : info;
    } catch (err) {
      return null;
    }
  }

  function isValidRect(rect) {
    return !!(rect && typeof rect.width === 'number' && typeof rect.height === 'number' && rect.width > 0 && rect.height > 0);
  }

  function applyWindowInfoSnapshot(info) {
    if (!info) return false;
    var docEl = document.documentElement;
    var safeTop = 0;
    if (info.safeArea && typeof info.safeArea.top === 'number') {
      safeTop = Math.max(0, info.safeArea.top);
    }
    // 严格按官方 getWindowInfo 规范读取 info.menuButtons.capsule（兼容旧字段兜底）
    var menuButtons = info.menuButtons || {};
    var cap = isValidRect(menuButtons.capsule)
      ? menuButtons.capsule
      : (isValidRect(info.capsule) ? info.capsule : null);

    var appliedButtons = false;
    if (cap) {
      var winW = info.windowWidth || global.innerWidth || 375;
      var capLeft = typeof cap.left === 'number' ? cap.left : (winW - cap.width - 12);
      var capRightClearance = Math.max(88, Math.ceil(winW - capLeft + 8));
      var alignedTop = Math.max(safeTop, Math.round(cap.top + Math.max(0, (cap.height - 28) / 2)));
      var tentTop = Math.max(-38, Math.min(0, Math.round(alignedTop - 66)));
      docEl.style.setProperty('--host-top-inset', alignedTop + 'px');
      docEl.style.setProperty('--host-capsule-right', capRightClearance + 'px');
      docEl.style.setProperty('--tent-top', tentTop + 'px');
      docEl.classList.add('has-host-capsule');
      appliedButtons = true;
    } else {
      var legacyRects = [menuButtons.back, menuButtons.me, menuButtons.share].filter(isValidRect);
      if (legacyRects.length > 0) {
        var contentTop = legacyRects.reduce(function (acc, r) {
          var bottom = typeof r.bottom === 'number' ? r.bottom : (r.top + r.height);
          return Math.max(acc, bottom);
        }, safeTop);
        docEl.style.setProperty('--host-top-inset', Math.round(contentTop + 6) + 'px');
        docEl.style.setProperty('--host-capsule-right', '0px');
        docEl.style.setProperty('--tent-top', '0px');
        docEl.classList.remove('has-host-capsule');
        appliedButtons = true;
      } else if (safeTop > 0) {
        docEl.style.setProperty('--host-top-inset', Math.round(safeTop + 4) + 'px');
      }
    }

    if (info.safeArea && typeof info.windowHeight === 'number' && typeof info.safeArea.bottom === 'number') {
      var bottomInset = Math.max(0, info.windowHeight - info.safeArea.bottom);
      if (bottomInset > 0) {
        docEl.style.setProperty('--host-bottom-inset', bottomInset + 'px');
      }
    }
    return appliedButtons;
  }

  async function refreshWindowInfo() {
    var mt = getMiniTool();
    if (!mt || typeof mt.getWindowInfo !== 'function') return false;
    var ver = await getClientVersion();
    if (ver > 0 && ver < WINDOW_MIN_VER) return false;
    try {
      var info = await mt.getWindowInfo();
      return applyWindowInfoSnapshot(info);
    } catch (err) {
      return false;
    }
  }

  async function applyWindowInsets() {
    var docEl = document.documentElement;
    var updateHeight = function () {
      docEl.style.setProperty('--app-height', global.innerHeight + 'px');
    };
    updateHeight();

    // 首帧优先应用 launchOptions.miniToolEnv.windowInfo 启动快照
    var xhs = global.xhs;
    var initInfo = xhs && xhs.launchOptions && xhs.launchOptions.miniToolEnv && xhs.launchOptions.miniToolEnv.windowInfo;
    if (initInfo) {
      applyWindowInfoSnapshot(initInfo);
    }

    // 异步读取实测按钮矩形；若首帧胶囊尚未完成布局则短延时复测
    var gotButtons = await refreshWindowInfo();
    if (!gotButtons) {
      setTimeout(function () { refreshWindowInfo(); }, 180);
      setTimeout(function () { refreshWindowInfo(); }, 500);
    }

    global.addEventListener('resize', function () {
      updateHeight();
      refreshWindowInfo();
    });
  }

  // 严格遵守容器规范：仅使用 window.xhs.miniTool.setStorage/getStorage，绝不回退浏览器存储
  async function getStorageData(key) {
    var ver = await getClientVersion();
    var mt = getMiniTool();
    if (ver < STORAGE_MIN_VER || !mt || typeof mt.getStorage !== 'function') {
      storagePersistent = false;
      return { ok: false, persistent: false, value: Object.prototype.hasOwnProperty.call(memoryStore, key) ? memoryStore[key] : null };
    }
    try {
      var res = await mt.getStorage({ key: key });
      storagePersistent = true;
      if (!res || res.data === undefined || res.data === null || res.data === '') {
        return { ok: true, persistent: true, value: null };
      }
      var parsed = typeof res.data === 'string' ? JSON.parse(res.data) : res.data;
      memoryStore[key] = parsed;
      return { ok: true, persistent: true, value: parsed };
    } catch (err) {
      // 读取失败不当无数据覆盖旧存档
      return { ok: false, persistent: false, value: Object.prototype.hasOwnProperty.call(memoryStore, key) ? memoryStore[key] : null };
    }
  }

  async function setStorageData(key, value) {
    memoryStore[key] = value;
    var serialized;
    try {
      serialized = JSON.stringify(value);
    } catch (err) {
      return false;
    }
    var ver = await getClientVersion();
    var mt = getMiniTool();
    if (ver < STORAGE_MIN_VER || !mt || typeof mt.setStorage !== 'function') {
      storagePersistent = false;
      return false;
    }
    try {
      var res = await mt.setStorage({ key: key, data: serialized });
      var ok = !!(res && res.errMsg === 'setStorage:ok');
      storagePersistent = ok;
      return ok;
    } catch (err) {
      return false;
    }
  }

  async function hapticTap(level) {
    var ver = await getClientVersion();
    var mt = getMiniTool();
    if (ver < HAPTIC_MIN_VER || !mt || typeof mt.vibrateShort !== 'function') return;
    try {
      await mt.vibrateShort({ type: level || 'medium' });
    } catch (err) {}
  }

  async function hapticHeavySeal() {
    var ver = await getClientVersion();
    var mt = getMiniTool();
    if (ver < HAPTIC_MIN_VER || !mt) return;
    try {
      if (typeof mt.vibrateLong === 'function') {
        await mt.vibrateLong();
      } else if (typeof mt.vibrateShort === 'function') {
        await mt.vibrateShort({ type: 'heavy' });
      }
    } catch (err) {}
  }

  async function startCardGyro(onTilt) {
    await stopCardGyro();
    var ver = await getClientVersion();
    var mt = getMiniTool();
    if (ver < GYRO_MIN_VER || !mt || typeof mt.startGyroscope !== 'function' || typeof mt.onGyroscopeChange !== 'function') {
      return false;
    }
    var tx = 0;
    var ty = 0;
    gyroListener = function (res) {
      if (!res) return;
      var gx = Number(res.y) || 0;
      var gy = Number(res.x) || 0;
      tx = Math.max(-1, Math.min(1, tx * 0.86 + gx * 0.14));
      ty = Math.max(-1, Math.min(1, ty * 0.86 + gy * 0.14));
      onTilt(tx, ty);
    };
    try {
      mt.onGyroscopeChange(gyroListener);
      await mt.startGyroscope({ interval: 'ui' });
      gyroActive = true;
      return true;
    } catch (err) {
      gyroListener = null;
      gyroActive = false;
      return false;
    }
  }

  async function stopCardGyro() {
    var mt = getMiniTool();
    if (gyroListener && mt && typeof mt.offGyroscopeChange === 'function') {
      try { mt.offGyroscopeChange(gyroListener); } catch (err) {}
    }
    gyroListener = null;
    if (gyroActive && mt && typeof mt.stopGyroscope === 'function') {
      try { await mt.stopGyroscope(); } catch (err) {}
    }
    gyroActive = false;
  }

  async function dataUrlToTempPath(dataUrl) {
    var mt = getMiniTool();
    if (!mt || typeof mt.writeTempFile !== 'function') {
      return { path: dataUrl, isTempFile: false };
    }
    try {
      var res = await mt.writeTempFile({ data: dataUrl });
      if (res && res.filePath) {
        return { path: res.filePath, isTempFile: true };
      }
    } catch (err) {}
    return { path: dataUrl, isTempFile: false };
  }

  async function publishWarNote(card1DataUrl, card2DataUrl, hero) {
    var mt = getMiniTool();
    if (!mt || typeof mt.postNote !== 'function') {
      return { ok: false, reason: 'preview_only' };
    }
    try {
      var f1 = await dataUrlToTempPath(card1DataUrl);
      var f2 = await dataUrlToTempPath(card2DataUrl);
      var title = '测出三国本命：' + hero.name + '（字' + hero.courtesy + '）';
      if (title.length > 20) title = title.slice(0, 20);
      var content =
        '七道三国生死局，测出我的乱世真身是【' + hero.name + ' · ' + hero.role + '】！\n' +
        '「' + hero.quote + '」\n\n' +
        '▸ 生死知己：' + hero.ally.name + '\n' +
        '▸ 宿命死敌：' + hero.rival.name + '\n' +
        hero.ally.callout + '\n\n' +
        '#三国 #历史人物测试 #三国志 #性格测试 #乱世将星录';
      await mt.postNote({
        title: title,
        content: content,
        pageType: 'photo_publish',
        mediaInfo: {
          image_resources: [{ url: f1.path }, { url: f2.path }]
        }
      });
      return { ok: true };
    } catch (err) {
      return { ok: false, reason: (err && err.errMsg) || 'post_failed' };
    }
  }

  async function saveToAlbum(dataUrl) {
    var ver = await getClientVersion();
    var mt = getMiniTool();
    if (ver < ALBUM_MIN_VER || !mt || typeof mt.saveImageToPhotosAlbum !== 'function') {
      return { ok: false, reason: 'preview_only' };
    }
    try {
      var f = await dataUrlToTempPath(dataUrl);
      await mt.saveImageToPhotosAlbum({ filePath: f.path });
      return { ok: true };
    } catch (err) {
      return { ok: false, reason: (err && err.errMsg) || 'save_failed' };
    }
  }

  async function openCommentCallout(cardDataUrl, hero, customCallout, rawFullText) {
    var ver = await getClientVersion();
    var mt = getMiniTool();
    if (ver < COMMENT_MIN_VER || !mt || typeof mt.interactionOpenApi !== 'function') {
      return { ok: false, reason: 'preview_only' };
    }
    try {
      var f = await dataUrlToTempPath(cardDataUrl);
      var calloutLine = (typeof customCallout === 'string' && customCallout) ? customCallout : hero.ally.callout;
      var finalContent = rawFullText
        ? calloutLine
        : ('我测出【' + hero.name + '·' + hero.courtesy + '】！' + calloutLine);
      var payload = {
        action: 'post_comment',
        content: finalContent,
        miniToolSnapshotInfo: JSON.stringify({ fromCommentHero: hero.id })
      };
      if (f.isTempFile) {
        payload.media_bean = [{ media_type: 'image', cover_image_url: f.path }];
      }
      await mt.interactionOpenApi({
        payload: payload,
        saveToAlbum: false
      });
      return { ok: true };
    } catch (err) {
      return { ok: false, reason: (err && err.errMsg) || 'comment_failed' };
    }
  }

  async function shareToolCard(cardDataUrl) {
    var ver = await getClientVersion();
    var mt = getMiniTool();
    if (ver < SHARE_MIN_VER || !mt || typeof mt.share !== 'function') {
      return { ok: false, reason: 'unsupported' };
    }
    try {
      var f = await dataUrlToTempPath(cardDataUrl);
      await mt.share({ type: 'image', imageUrl: f.path });
      return { ok: true };
    } catch (err) {
      return { ok: false, reason: (err && err.errMsg) || 'share_failed' };
    }
  }

  function hasHostContainer() {
    return !!getMiniTool();
  }

  function isStoragePersistent() {
    return storagePersistent;
  }

  global.SANGUO_PLATFORM = {
    applyWindowInsets: applyWindowInsets,
    readLaunchSnapshot: readLaunchSnapshot,
    getStorageData: getStorageData,
    setStorageData: setStorageData,
    hapticTap: hapticTap,
    hapticHeavySeal: hapticHeavySeal,
    startCardGyro: startCardGyro,
    stopCardGyro: stopCardGyro,
    publishWarNote: publishWarNote,
    saveToAlbum: saveToAlbum,
    openCommentCallout: openCommentCallout,
    shareToolCard: shareToolCard,
    hasHostContainer: hasHostContainer,
    isStoragePersistent: isStoragePersistent
  };
})(window);
