(function () {
  'use strict';

  var DATA = window.SANGUO_DATA;
  var PLATFORM = window.SANGUO_PLATFORM;
  var POSTER = window.SANGUO_POSTER;

  var STORAGE_UNLOCKED_KEY = 'sanguo_unlocked_heroes_v1';
  var STORAGE_LAST_FATE_KEY = 'sanguo_last_fate_v1';
  var STORAGE_MUTED_KEY = 'sanguo_sound_muted_v1';
  var SLAT_SEALS = ['甲', '乙', '丙'];

  var state = {
    phase: 'quiz', // 'quiz' | 'result'
    stepIndex: 0,
    choices: [],
    lastEcho: '',
    lastVoiceKey: '',
    unlockedMap: {},
    newlyUnlockedId: null,
    currentResult: null,
    cachedPosters: null,
    posterViewMode: 'both',
    activeCalloutText: '',
    resumableQuiz: false,
    busyAction: false,
    reducedMotion: false,
    soundMuted: false
  };

  var toastTimer = null;
  var typeTimer = null;
  var settleTimer = null;
  var emberRaf = 0;
  var embersRunning = false;
  var audioCtx = null;
  var audioOutNode = null;
  var masterGain = null;
  var voiceGain = null;
  var ambienceGain = null;
  var ambienceStarted = false;
  var ambienceChordTimer = null;
  var ambienceCrackleTimer = null;
  var audioUnlocked = false;
  var noiseBuffer = null;
  var pinkBuffer = null;
  var currentSpeechText = '';
  var currentVoiceKey = '';
  var speechSeq = 0;
  var voicePlayedOnce = false;
  var voiceBufferCache = {};
  var voiceDecoding = {};
  var activeVoiceSource = null;

  var AMBIENCE_NOTES = [261.63, 293.66, 329.63, 392.00, 440.00, 523.25];

  function $(id) {
    return document.getElementById(id);
  }

  // 适配移动端静音拨片（iOS 17+/18+ WKWebView playback 会话）
  function promotePlaybackAudioSession() {
    try {
      if (navigator.audioSession && navigator.audioSession.type !== 'playback') {
        navigator.audioSession.type = 'playback';
      }
    } catch (err) {}
  }

  function base64ToArrayBuffer(b64) {
    var bin = window.atob(b64);
    var len = bin.length;
    var bytes = new Uint8Array(len);
    for (var i = 0; i < len; i += 1) {
      bytes[i] = bin.charCodeAt(i);
    }
    return bytes.buffer;
  }

  function preloadVoiceClip(voiceKey) {
    if (!audioCtx || !voiceKey || voiceBufferCache[voiceKey] || voiceDecoding[voiceKey]) return;
    var voices = window.SANGUO_VOICES;
    if (!voices || !voices[voiceKey]) return;
    voiceDecoding[voiceKey] = true;
    try {
      var ab = base64ToArrayBuffer(voices[voiceKey]);
      audioCtx.decodeAudioData(
        ab,
        function (decoded) {
          delete voiceDecoding[voiceKey];
          if (decoded) {
            voiceBufferCache[voiceKey] = decoded;
          }
        },
        function () {
          delete voiceDecoding[voiceKey];
        }
      );
    } catch (err) {
      delete voiceDecoding[voiceKey];
    }
  }

  // 原生 Web Audio 帅帐氛围声场 + 离线评书人声 + 克制器物触响（经动力学压限器防破音）
  function ensureAudioCtx() {
    if (state.soundMuted) return null;
    promotePlaybackAudioSession();
    var Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return null;
    if (!audioCtx) {
      try {
        audioCtx = new Ctx();
        masterGain = audioCtx.createGain();
        masterGain.gain.setValueAtTime(1.0, audioCtx.currentTime);
        masterGain.connect(audioCtx.destination);

        if (typeof audioCtx.createDynamicsCompressor === 'function') {
          var comp = audioCtx.createDynamicsCompressor();
          comp.threshold.setValueAtTime(-14, audioCtx.currentTime);
          comp.knee.setValueAtTime(12, audioCtx.currentTime);
          comp.ratio.setValueAtTime(3.5, audioCtx.currentTime);
          comp.attack.setValueAtTime(0.004, audioCtx.currentTime);
          comp.release.setValueAtTime(0.18, audioCtx.currentTime);
          comp.connect(masterGain);
          audioOutNode = comp;
        } else {
          audioOutNode = masterGain;
        }

        voiceGain = audioCtx.createGain();
        voiceGain.gain.setValueAtTime(1.22, audioCtx.currentTime);
        voiceGain.connect(audioOutNode);
      } catch (err) {
        audioCtx = null;
        return null;
      }
    }
    if (audioCtx.state === 'suspended') {
      try {
        var p = audioCtx.resume();
        if (p && typeof p.then === 'function') {
          p.then(function () {
            if (!state.soundMuted && !document.hidden) {
              startTentAmbience();
            }
          }).catch(function () {});
        }
      } catch (err) {}
    }
    if (!noiseBuffer && audioCtx) {
      try {
        var sr = audioCtx.sampleRate || 44100;
        var len = Math.floor(sr * 0.3);
        noiseBuffer = audioCtx.createBuffer(1, len, sr);
        var data = noiseBuffer.getChannelData(0);
        for (var i = 0; i < len; i += 1) {
          data[i] = Math.random() * 2 - 1;
        }
      } catch (err) {}
    }
    if (!pinkBuffer && audioCtx) {
      try {
        var psr = audioCtx.sampleRate || 44100;
        var plen = Math.floor(psr * 3.0);
        pinkBuffer = audioCtx.createBuffer(1, plen, psr);
        var pdata = pinkBuffer.getChannelData(0);
        var b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
        for (var j = 0; j < plen; j += 1) {
          var white = Math.random() * 2 - 1;
          b0 = 0.99886 * b0 + white * 0.0555179;
          b1 = 0.99332 * b1 + white * 0.0750759;
          b2 = 0.96900 * b2 + white * 0.1538520;
          b3 = 0.86650 * b3 + white * 0.3104856;
          b4 = 0.55000 * b4 + white * 0.5329522;
          b5 = -0.7616 * b5 - white * 0.0168980;
          pdata[j] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.14;
          b6 = white * 0.115926;
        }
      } catch (err) {}
    }
    preloadVoiceClip('q1_intro');
    return audioCtx;
  }

  function withRunningAudio(cb) {
    if (state.soundMuted) return;
    var ctx = ensureAudioCtx();
    if (!ctx) return;
    if (ctx.state === 'running') {
      cb(ctx);
    } else if (typeof ctx.resume === 'function') {
      try {
        var p = ctx.resume();
        if (p && typeof p.then === 'function') {
          p.then(function () {
            if (!state.soundMuted && ctx.state === 'running') cb(ctx);
          }).catch(function () {});
        }
      } catch (err) {}
    }
  }

  // 帅帐夜阑背景氛围声场：炭盆暖火声 + 炭火轻微哔剥 + 汉宫五声古琴箫韵（播报时柔和闪避）
  function setAmbienceDuck(isSpeakingNow) {
    if (!ambienceGain || !audioCtx) return;
    try {
      var target = state.soundMuted ? 0.0001 : (isSpeakingNow ? 0.34 : 1.0);
      ambienceGain.gain.setTargetAtTime(target, audioCtx.currentTime, 0.18);
    } catch (err) {}
  }

  function pluckAmbientGuqinNote() {
    if (state.soundMuted || document.hidden || !audioCtx || audioCtx.state !== 'running' || !ambienceGain) return;
    try {
      var now = audioCtx.currentTime;
      var freq = AMBIENCE_NOTES[Math.floor(Math.random() * AMBIENCE_NOTES.length)];
      var osc = audioCtx.createOscillator();
      var overtone = audioCtx.createOscillator();
      var flt = audioCtx.createBiquadFilter();
      var g = audioCtx.createGain();

      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now);
      overtone.type = 'sine';
      overtone.frequency.setValueAtTime(freq * 2, now);

      flt.type = 'lowpass';
      flt.frequency.setValueAtTime(1280, now);

      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(0.16, now + 0.14);
      g.gain.exponentialRampToValueAtTime(0.0008, now + 2.65);

      var gOver = audioCtx.createGain();
      gOver.gain.setValueAtTime(0.38, now);

      osc.connect(flt);
      overtone.connect(gOver);
      gOver.connect(flt);
      flt.connect(g);
      g.connect(ambienceGain);

      osc.start(now);
      overtone.start(now);
      osc.stop(now + 2.75);
      overtone.stop(now + 2.75);
    } catch (err) {}
  }

  function triggerHearthCrackle() {
    if (state.soundMuted || document.hidden || !audioCtx || audioCtx.state !== 'running' || !ambienceGain || !noiseBuffer) return;
    try {
      var now = audioCtx.currentTime;
      var src = audioCtx.createBufferSource();
      var flt = audioCtx.createBiquadFilter();
      var g = audioCtx.createGain();
      src.buffer = noiseBuffer;
      flt.type = 'bandpass';
      flt.frequency.setValueAtTime(750 + Math.random() * 850, now);
      flt.Q.setValueAtTime(3.2, now);
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.075, now + 0.003);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.018);
      src.connect(flt);
      flt.connect(g);
      g.connect(ambienceGain);
      src.start(now, Math.random() * 0.15, 0.022);
    } catch (err) {}
  }

  function scheduleNextAmbientNote() {
    if (ambienceChordTimer) clearTimeout(ambienceChordTimer);
    if (state.soundMuted || document.hidden) return;
    var nextMs = 2400 + Math.floor(Math.random() * 1000);
    ambienceChordTimer = setTimeout(function () {
      pluckAmbientGuqinNote();
      scheduleNextAmbientNote();
    }, nextMs);
  }

  function scheduleNextAmbientCrackle() {
    if (ambienceCrackleTimer) clearTimeout(ambienceCrackleTimer);
    if (state.soundMuted || document.hidden) return;
    var nextMs = 600 + Math.floor(Math.random() * 1000);
    ambienceCrackleTimer = setTimeout(function () {
      triggerHearthCrackle();
      scheduleNextAmbientCrackle();
    }, nextMs);
  }

  function startTentAmbience() {
    if (state.soundMuted || document.hidden) return;
    var ctx = ensureAudioCtx();
    if (!ctx || ctx.state !== 'running') return;

    if (!ambienceStarted) {
      try {
        ambienceGain = ctx.createGain();
        ambienceGain.gain.setValueAtTime(0.001, ctx.currentTime);
        ambienceGain.gain.linearRampToValueAtTime(1.0, ctx.currentTime + 0.55);
        ambienceGain.connect(audioOutNode || masterGain || ctx.destination);

        // 1) 手机扬声器友好的帅帐炭盆暖风低吟（340Hz 温润频带）
        if (pinkBuffer) {
          var hearth = ctx.createBufferSource();
          hearth.buffer = pinkBuffer;
          hearth.loop = true;
          var hFilter = ctx.createBiquadFilter();
          hFilter.type = 'bandpass';
          hFilter.frequency.setValueAtTime(340, ctx.currentTime);
          hFilter.Q.setValueAtTime(0.85, ctx.currentTime);
          var hGain = ctx.createGain();
          hGain.gain.setValueAtTime(0.34, ctx.currentTime);
          hearth.connect(hFilter);
          hFilter.connect(hGain);
          hGain.connect(ambienceGain);
          hearth.start(ctx.currentTime);
        }

        // 2) 古琴空弦五度底韵（D4 + A3，经 520Hz 低通滤平）
        var padFlt = ctx.createBiquadFilter();
        padFlt.type = 'lowpass';
        padFlt.frequency.setValueAtTime(520, ctx.currentTime);
        padFlt.connect(ambienceGain);

        var drone1 = ctx.createOscillator();
        var gD1 = ctx.createGain();
        drone1.type = 'triangle';
        drone1.frequency.setValueAtTime(293.66, ctx.currentTime);
        gD1.gain.setValueAtTime(0.028, ctx.currentTime);
        drone1.connect(gD1);
        gD1.connect(padFlt);
        drone1.start(ctx.currentTime);

        var drone2 = ctx.createOscillator();
        var gD2 = ctx.createGain();
        drone2.type = 'sine';
        drone2.frequency.setValueAtTime(220.00, ctx.currentTime);
        gD2.gain.setValueAtTime(0.036, ctx.currentTime);
        drone2.connect(gD2);
        gD2.connect(padFlt);
        drone2.start(ctx.currentTime);

        ambienceStarted = true;
        pluckAmbientGuqinNote();
      } catch (err) {}
    } else if (ambienceGain) {
      setAmbienceDuck(!!activeVoiceSource);
    }
    scheduleNextAmbientNote();
    scheduleNextAmbientCrackle();
  }

  function stopTentAmbience() {
    if (ambienceChordTimer) {
      clearTimeout(ambienceChordTimer);
      ambienceChordTimer = null;
    }
    if (ambienceCrackleTimer) {
      clearTimeout(ambienceCrackleTimer);
      ambienceCrackleTimer = null;
    }
  }

  // 1) 轻柔漆木令签轻触声（降低 70% 音量，绝不抢观局先生人声与帅帐氛围）
  function sfxSlipTap() {
    withRunningAudio(function (ctx) {
      try {
        var now = ctx.currentTime;
        var out = audioOutNode || masterGain || ctx.destination;

        var osc = ctx.createOscillator();
        var gOsc = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(340, now);
        osc.frequency.exponentialRampToValueAtTime(155, now + 0.055);
        gOsc.gain.setValueAtTime(0.068, now);
        gOsc.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
        osc.connect(gOsc);
        gOsc.connect(out);
        osc.start(now);
        osc.stop(now + 0.065);

        if (noiseBuffer) {
          var src = ctx.createBufferSource();
          var flt = ctx.createBiquadFilter();
          var gNoise = ctx.createGain();
          src.buffer = noiseBuffer;
          flt.type = 'bandpass';
          flt.frequency.setValueAtTime(980, now);
          flt.Q.setValueAtTime(2.8, now);
          gNoise.gain.setValueAtTime(0.048, now);
          gNoise.gain.exponentialRampToValueAtTime(0.001, now + 0.04);
          src.connect(flt);
          flt.connect(gNoise);
          gNoise.connect(out);
          src.start(now);
          src.stop(now + 0.045);
        }
      } catch (err) {}
    });
  }

  // 2) 极轻柔狼毫朱笔掠过舆图声
  function sfxBrushMarch() {
    withRunningAudio(function (ctx) {
      if (!noiseBuffer) return;
      try {
        var now = ctx.currentTime + 0.02;
        var out = audioOutNode || masterGain || ctx.destination;
        var src = ctx.createBufferSource();
        var flt = ctx.createBiquadFilter();
        var gain = ctx.createGain();
        src.buffer = noiseBuffer;
        flt.type = 'bandpass';
        flt.frequency.setValueAtTime(1420, now);
        flt.frequency.exponentialRampToValueAtTime(860, now + 0.16);
        flt.Q.setValueAtTime(1.8, now);
        gain.gain.setValueAtTime(0.001, now);
        gain.gain.linearRampToValueAtTime(0.032, now + 0.025);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.17);
        src.connect(flt);
        flt.connect(gain);
        gain.connect(out);
        src.start(now);
        src.stop(now + 0.18);
      } catch (err) {}
    });
  }

  // 3) 汉末传国玉玺砸落定鼎的金石重响与编钟余韵
  function sfxJadeSealSlam() {
    withRunningAudio(function (ctx) {
      try {
        var now = ctx.currentTime;
        var out = audioOutNode || masterGain || ctx.destination;

        var sub = ctx.createOscillator();
        var gSub = ctx.createGain();
        sub.type = 'triangle';
        sub.frequency.setValueAtTime(210, now);
        sub.frequency.exponentialRampToValueAtTime(58, now + 0.28);
        gSub.gain.setValueAtTime(0.28, now);
        gSub.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
        sub.connect(gSub);
        gSub.connect(out);
        sub.start(now);
        sub.stop(now + 0.31);

        if (noiseBuffer) {
          var nSrc = ctx.createBufferSource();
          var nFlt = ctx.createBiquadFilter();
          var gN = ctx.createGain();
          nSrc.buffer = noiseBuffer;
          nFlt.type = 'bandpass';
          nFlt.frequency.setValueAtTime(760, now);
          nFlt.Q.setValueAtTime(1.5, now);
          gN.gain.setValueAtTime(0.2, now);
          gN.gain.exponentialRampToValueAtTime(0.001, now + 0.095);
          nSrc.connect(nFlt);
          nFlt.connect(gN);
          gN.connect(out);
          nSrc.start(now);
          nSrc.stop(now + 0.1);
        }

        var bellFreqs = [293.66, 440.00, 587.33];
        for (var b = 0; b < bellFreqs.length; b += 1) {
          var chime = ctx.createOscillator();
          var gChime = ctx.createGain();
          chime.type = b === 0 ? 'triangle' : 'sine';
          chime.frequency.setValueAtTime(bellFreqs[b], now);
          gChime.gain.setValueAtTime(0.08, now);
          gChime.gain.exponentialRampToValueAtTime(0.0008, now + 0.72);
          chime.connect(gChime);
          gChime.connect(out);
          chime.start(now);
          chime.stop(now + 0.75);
        }
      } catch (err) {}
    });
  }

  function stopVoiceSpeak() {
    speechSeq += 1;
    if (activeVoiceSource) {
      try { activeVoiceSource.onended = null; } catch (err) {}
      try { activeVoiceSource.stop(0); } catch (err) {}
      try { activeVoiceSource.disconnect(); } catch (err) {}
      activeVoiceSource = null;
    }
    if (window.speechSynthesis) {
      try { window.speechSynthesis.cancel(); } catch (err) {}
    }
    setAmbienceDuck(false);
  }

  function startDecodedVoiceBuffer(ctx, buf, mySeq) {
    if (mySeq !== speechSeq || state.soundMuted || document.hidden || !buf) return;
    try {
      if (activeVoiceSource) {
        try { activeVoiceSource.onended = null; } catch (err) {}
        try { activeVoiceSource.stop(0); } catch (err) {}
        try { activeVoiceSource.disconnect(); } catch (err) {}
        activeVoiceSource = null;
      }
      var src = ctx.createBufferSource();
      src.buffer = buf;
      var out = voiceGain || audioOutNode || masterGain || ctx.destination;
      src.connect(out);
      activeVoiceSource = src;
      voicePlayedOnce = true;
      setAmbienceDuck(true);
      src.onended = function () {
        if (activeVoiceSource === src) {
          activeVoiceSource = null;
          setAmbienceDuck(false);
        }
      };
      src.start(0);
    } catch (err) {
      setAmbienceDuck(false);
    }
  }

  // 离线神经网络说书人声播报（跳过或切换到下一题/结果页时立即打断旧句、换播新句）
  function playVoiceClip(voiceKey) {
    stopVoiceSpeak();
    if (!voiceKey) return;
    currentVoiceKey = voiceKey;
    if (state.soundMuted || document.hidden) return;
    var voices = window.SANGUO_VOICES;
    if (!voices || !voices[voiceKey]) return;

    var mySeq = speechSeq;
    withRunningAudio(function (ctx) {
      if (mySeq !== speechSeq || state.soundMuted || document.hidden) return;
      if (voiceBufferCache[voiceKey]) {
        startDecodedVoiceBuffer(ctx, voiceBufferCache[voiceKey], mySeq);
        return;
      }
      try {
        var ab = base64ToArrayBuffer(voices[voiceKey]);
        ctx.decodeAudioData(
          ab,
          function (decoded) {
            if (decoded) {
              voiceBufferCache[voiceKey] = decoded;
              if (mySeq === speechSeq && !state.soundMuted && !document.hidden) {
                startDecodedVoiceBuffer(ctx, decoded, mySeq);
              }
            }
          },
          function () {}
        );
      } catch (err) {}
    });
  }

  function updateSoundToggleUi() {
    var btn = $('sound-toggle-btn');
    if (!btn) return;
    btn.classList.toggle('is-muted', state.soundMuted);
    btn.setAttribute('aria-pressed', state.soundMuted ? 'true' : 'false');
    btn.setAttribute('aria-label', state.soundMuted ? '开启帅帐氛围与播报' : '静音帅帐氛围与播报');
  }

  function toggleSoundMute() {
    state.soundMuted = !state.soundMuted;
    audioUnlocked = true;
    updateSoundToggleUi();
    PLATFORM.setStorageData(STORAGE_MUTED_KEY, state.soundMuted ? 1 : 0);
    if (state.soundMuted) {
      stopVoiceSpeak();
      stopTentAmbience();
      if (audioCtx && audioCtx.state === 'running') {
        try { audioCtx.suspend(); } catch (err) {}
      }
      showToast('已关闭帅帐氛围与人声播报');
    } else {
      ensureAudioCtx();
      startTentAmbience();
      if (state.phase === 'result' && state.currentResult) {
        playVoiceClip('hero_' + state.currentResult.hero.id);
      } else if (currentVoiceKey) {
        playVoiceClip(currentVoiceKey);
      }
      showToast('已开启帅帐氛围与评书播报');
    }
  }

  // 常驻观局先生：纯文字逐字流式慢打（零打字机杂音）+ 真人说书播报
  function stopTypeSpeak() {
    if (typeTimer) {
      clearTimeout(typeTimer);
      typeTimer = null;
    }
    stopVoiceSpeak();
    var dock = $('chronicler-dock');
    if (dock) dock.classList.remove('is-speaking');
  }

  function typeSpeak(text, opts) {
    var options = opts || {};
    var full = String(text || '');
    currentSpeechText = full;
    var typedEl = $('chronicler-typed');
    var dock = $('chronicler-dock');
    if (!typedEl) return;

    if (typeTimer) {
      clearTimeout(typeTimer);
      typeTimer = null;
    }

    if (!options.silentVoice && options.voiceKey) {
      playVoiceClip(options.voiceKey);
    }

    if (state.reducedMotion || options.instant) {
      typedEl.textContent = full;
      if (dock) dock.classList.remove('is-speaking');
      return;
    }

    typedEl.textContent = '';
    if (dock) dock.classList.add('is-speaking');

    var idx = 0;
    var baseMs = options.speed || 38;

    function stepChar() {
      if (idx >= full.length) {
        typeTimer = null;
        if (dock) dock.classList.remove('is-speaking');
        return;
      }
      idx += 1;
      var ch = full.charAt(idx - 1);
      typedEl.textContent = full.slice(0, idx);

      var waitMs = baseMs;
      if ('，、；：'.indexOf(ch) !== -1) {
        waitMs = 115;
      } else if ('。！？—…'.indexOf(ch) !== -1) {
        waitMs = 165;
      }
      typeTimer = setTimeout(stepChar, waitMs);
    }

    typeTimer = setTimeout(stepChar, 45);
  }

  // 帅帐内缓慢升腾的炭盆火星微粒（页面不可见或开启减少动态效果时自动停帧）
  function initTentEmbers() {
    if (state.reducedMotion) return;
    var cvs = $('tent-embers-canvas');
    if (!cvs || !cvs.getContext) return;
    var ctx = cvs.getContext('2d');
    var dpr = Math.min(2, window.devicePixelRatio || 1);
    var w = 390;
    var h = 844;
    var sparks = [];
    var COUNT = 15;

    function resize() {
      var shell = $('app-shell');
      if (!shell) return;
      w = Math.max(320, shell.clientWidth || 390);
      h = Math.max(640, shell.clientHeight || 844);
      cvs.width = Math.round(w * dpr);
      cvs.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    function spawn(initial) {
      // 主要从帅案左侧铜灯与炭盆方向缓缓飘起，斜向散入帅帐夜色
      var fromHearth = Math.random() < 0.72;
      return {
        x: fromHearth ? w * (0.08 + Math.random() * 0.34) : w * Math.random(),
        y: initial ? h * (0.12 + Math.random() * 0.82) : h * (0.28 + Math.random() * 0.65),
        vx: 0.14 + Math.random() * 0.32,
        vy: -(0.24 + Math.random() * 0.48),
        r: 0.9 + Math.random() * 1.5,
        alpha: 0.18 + Math.random() * 0.48,
        phase: Math.random() * Math.PI * 2
      };
    }

    resize();
    window.addEventListener('resize', resize);
    for (var i = 0; i < COUNT; i += 1) {
      sparks.push(spawn(true));
    }

    function tick() {
      if (!embersRunning) return;
      ctx.clearRect(0, 0, w, h);
      for (var s = 0; s < sparks.length; s += 1) {
        var p = sparks[s];
        p.phase += 0.035;
        p.x += p.vx + Math.sin(p.phase) * 0.18;
        p.y += p.vy;
        if (p.y < -10 || p.x > w + 10) {
          sparks[s] = spawn(false);
          continue;
        }
        var flick = p.alpha * (0.68 + 0.32 * Math.sin(p.phase * 1.7));
        ctx.beginPath();
        ctx.fillStyle = 'rgba(244, 158, 66, ' + flick.toFixed(3) + ')';
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
      }
      emberRaf = window.requestAnimationFrame(tick);
    }

    embersRunning = true;
    emberRaf = window.requestAnimationFrame(tick);

    document.addEventListener('visibilitychange', function () {
      if (document.hidden) {
        embersRunning = false;
        if (emberRaf) window.cancelAnimationFrame(emberRaf);
      } else if (!embersRunning && !state.reducedMotion) {
        embersRunning = true;
        emberRaf = window.requestAnimationFrame(tick);
      }
    });
  }

  function detectFlexGap() {
    try {
      var flex = document.createElement('div');
      flex.style.position = 'absolute';
      flex.style.visibility = 'hidden';
      flex.style.display = 'flex';
      flex.style.flexDirection = 'column';
      flex.style.rowGap = '1px';
      flex.appendChild(document.createElement('div'));
      flex.appendChild(document.createElement('div'));
      document.body.appendChild(flex);
      var ok = flex.scrollHeight === 1;
      flex.parentNode.removeChild(flex);
      if (ok) document.documentElement.classList.add('supports-flex-gap');
    } catch (err) {}
  }

  function checkReducedMotion() {
    try {
      return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    } catch (err) {
      return false;
    }
  }

  function showToast(msg) {
    var el = $('toast-banner');
    if (!el) return;
    el.textContent = msg;
    el.hidden = false;
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      el.hidden = true;
    }, 2600);
  }

  function findHeroById(id) {
    for (var i = 0; i < DATA.HEROES.length; i += 1) {
      if (DATA.HEROES[i].id === id) return DATA.HEROES[i];
    }
    return DATA.HEROES[0];
  }

  function countUnlocked(mapObj) {
    var src = mapObj || state.unlockedMap;
    var n = 0;
    for (var k in src) {
      if (Object.prototype.hasOwnProperty.call(src, k) && src[k]) {
        n += 1;
      }
    }
    return n;
  }

  function updateRosterBadge(pulse) {
    var txt = $('roster-count-text');
    var btn = $('roster-trigger');
    if (txt) {
      txt.textContent = '将星谱 ' + countUnlocked() + '/' + DATA.HEROES.length;
    }
    if (pulse && btn && !state.reducedMotion) {
      btn.classList.add('is-just-unlocked');
      setTimeout(function () {
        btn.classList.remove('is-just-unlocked');
      }, 900);
    }
  }

  function computeLiveProgress() {
    var facs = { wei: 0, shu: 0, wu: 0, qun: 0 };
    for (var i = 0; i < state.choices.length; i += 1) {
      var q = DATA.QUESTIONS[i];
      var cid = state.choices[i];
      var opt = null;
      for (var j = 0; j < q.options.length; j += 1) {
        if (q.options[j].id === cid) {
          opt = q.options[j];
          break;
        }
      }
      if (!opt) continue;
      for (var fk in opt.factions) {
        if (Object.prototype.hasOwnProperty.call(opt.factions, fk)) {
          facs[fk] += opt.factions[fk];
        }
      }
    }
    return facs;
  }

  function buildMarchCurvedPath(upToIndex) {
    var nodes = DATA.MAP_NODES;
    if (!nodes.length) return '';
    var d = 'M' + nodes[0].x + ',' + nodes[0].y;
    for (var i = 1; i <= upToIndex && i < nodes.length; i += 1) {
      var nd = nodes[i];
      if (typeof nd.qx === 'number' && typeof nd.qy === 'number') {
        d += ' Q' + nd.qx + ',' + nd.qy + ' ' + nd.x + ',' + nd.y;
      } else {
        d += ' L' + nd.x + ',' + nd.y;
      }
    }
    return d;
  }

  var prevMarchLen = 0;

  function advanceMarchLineOnly(targetIndex) {
    var activeTrack = $('march-track-active');
    if (!activeTrack) return;
    activeTrack.setAttribute('d', buildMarchCurvedPath(targetIndex));
    if (typeof activeTrack.getTotalLength === 'function') {
      try {
        var totalLen = activeTrack.getTotalLength();
        if (!state.reducedMotion && totalLen > prevMarchLen + 2) {
          var seg = totalLen - prevMarchLen;
          activeTrack.style.transition = 'none';
          activeTrack.style.strokeDasharray = totalLen + ' ' + totalLen;
          activeTrack.style.strokeDashoffset = String(seg);
          void activeTrack.getBoundingClientRect();
          activeTrack.style.transition = 'stroke-dashoffset 0.23s ease-out';
          activeTrack.style.strokeDashoffset = '0';
        }
        prevMarchLen = totalLen;
      } catch (err) {}
    }
  }

  function renderSandtableAndPennants() {
    var facs = computeLiveProgress();
    var topFac = '';
    var topVal = 0;
    var fk;
    for (fk in facs) {
      if (Object.prototype.hasOwnProperty.call(facs, fk) && facs[fk] > topVal) {
        topVal = facs[fk];
        topFac = fk;
      }
    }

    var pennants = document.querySelectorAll('#faction-strip .war-pennant');
    var i;
    for (i = 0; i < pennants.length; i += 1) {
      var code = pennants[i].getAttribute('data-fac');
      if (code === topFac && topVal > 0) {
        pennants[i].classList.add('is-leading');
      } else {
        pennants[i].classList.remove('is-leading');
      }
    }

    var activeTrack = $('march-track-active');
    if (activeTrack) {
      activeTrack.setAttribute('d', buildMarchCurvedPath(state.stepIndex));
      activeTrack.style.transition = 'none';
      activeTrack.style.strokeDasharray = 'none';
      activeTrack.style.strokeDashoffset = '0';
      if (typeof activeTrack.getTotalLength === 'function') {
        try {
          prevMarchLen = state.stepIndex === 0 ? 0 : activeTrack.getTotalLength();
        } catch (err) {}
      }
    }

    var group = $('map-nodes-group');
    if (group) {
      var html = '';
      for (i = 0; i < DATA.MAP_NODES.length; i += 1) {
        var n = DATA.MAP_NODES[i];
        var cls = 'map-node';
        if (i < state.stepIndex) cls += ' is-visited';
        else if (i === state.stepIndex) cls += ' is-current';
        var labelY = typeof n.dy === 'number' ? n.dy : 23;
        html += '<g class="' + cls + '" transform="translate(' + n.x + ',' + n.y + ')">';
        if (i === state.stepIndex) {
          html += '<circle class="node-pulse" r="20"></circle>';
          html += '<rect class="city-outer" x="-8.5" y="-8.5" width="17" height="17"></rect>';
          html += '<rect class="city-inner" x="-3.5" y="-3.5" width="7" height="7"></rect>';
          html += '<path class="city-pennant" d="M0,-9 L0,-30 L18,-23.5 L0,-17"></path>';
        } else {
          html += '<rect class="city-outer" x="-6.5" y="-6.5" width="13" height="13"></rect>';
        }
        html += '<text class="node-label" y="' + labelY + '">' + n.name + '</text>';
        html += '</g>';
      }
      group.innerHTML = html;
    }
  }

  function renderKanjiProgress() {
    var wrap = $('kanji-progress');
    if (!wrap) return;
    var list = DATA.STEP_KANJI || ['壹', '贰', '叁', '肆', '伍', '陆', '柒'];
    var parts = [];
    for (var i = 0; i < list.length; i += 1) {
      if (i === state.stepIndex) {
        parts.push('<b class="is-cur">' + list[i] + '</b>');
      } else if (i < state.stepIndex) {
        parts.push('<span class="is-done">' + list[i] + '</span>');
      } else {
        parts.push('<span>' + list[i] + '</span>');
      }
    }
    wrap.innerHTML = parts.join('');
  }

  function renderQuizStep(opts) {
    var options = opts || {};
    var q = DATA.QUESTIONS[state.stepIndex];
    if (!q) return;

    $('crisis-step-pill').textContent = '卷' + q.stepLabel;
    var shortYear = q.year.split(' · ')[0];
    $('crisis-era').textContent = shortYear + ' · ' + q.place;
    $('crisis-title').textContent = q.title;
    $('crisis-scene').textContent = q.scene;

    if (!options.keepSpeech) {
      var line = options.speechLine || (state.lastEcho && state.stepIndex > 0 ? state.lastEcho : q.chroniclerIntro);
      var vKey = options.voiceKey || (state.lastVoiceKey && state.stepIndex > 0 ? state.lastVoiceKey : q.id + '_intro');
      typeSpeak(line, { instant: !!options.instantSpeech, voiceKey: vKey });
    }

    var stack = $('choices-stack');
    stack.classList.remove('has-pick');
    var btns = '';
    for (var i = 0; i < q.options.length; i += 1) {
      var opt = q.options[i];
      btns +=
        '<button type="button" class="choice-slat" data-choice-index="' + i + '">' +
          '<span class="slat-seal" aria-hidden="true">' + SLAT_SEALS[i] + '</span>' +
          '<span class="slat-body">' +
            '<strong class="slat-tag">' + opt.tag + '</strong>' +
            '<span class="slat-text">' + opt.text + '</span>' +
          '</span>' +
        '</button>';
    }
    stack.innerHTML = btns;

    renderKanjiProgress();
    renderSandtableAndPennants();
  }

  function buildRadarSvg(stats, accentColor) {
    var cx = 107;
    var cy = 79;
    var radius = 46;
    var keys = DATA.STAT_KEYS;
    var count = keys.length;
    var rings = [0.38, 0.68, 1.0];
    var parts = ['<svg viewBox="0 0 214 152" width="214" height="152" aria-hidden="true">'];
    var rIdx, i, angle, r, pts;

    for (rIdx = 0; rIdx < rings.length; rIdx += 1) {
      pts = [];
      for (i = 0; i < count; i += 1) {
        angle = -Math.PI / 2 + (Math.PI * 2 * i) / count;
        r = radius * rings[rIdx];
        pts.push((cx + Math.cos(angle) * r).toFixed(1) + ',' + (cy + Math.sin(angle) * r).toFixed(1));
      }
      parts.push(
        '<polygon points="' + pts.join(' ') + '" fill="none" stroke="' +
        (rIdx === 2 ? 'rgba(200,155,84,0.46)' : 'rgba(200,155,84,0.18)') + '" stroke-width="1.2"/>'
      );
    }

    for (i = 0; i < count; i += 1) {
      angle = -Math.PI / 2 + (Math.PI * 2 * i) / count;
      parts.push(
        '<line x1="' + cx + '" y1="' + cy + '" x2="' +
        (cx + Math.cos(angle) * radius).toFixed(1) + '" y2="' +
        (cy + Math.sin(angle) * radius).toFixed(1) +
        '" stroke="rgba(200,155,84,0.2)" stroke-width="1"/>'
      );
    }

    pts = [];
    for (i = 0; i < count; i += 1) {
      angle = -Math.PI / 2 + (Math.PI * 2 * i) / count;
      var val = Math.max(25, Math.min(100, Number(stats[keys[i].key]) || 60)) / 100;
      r = radius * val;
      pts.push((cx + Math.cos(angle) * r).toFixed(1) + ',' + (cy + Math.sin(angle) * r).toFixed(1));
    }
    parts.push(
      '<polygon points="' + pts.join(' ') + '" fill="rgba(200,155,84,0.28)" stroke="' +
      (accentColor || '#E6C182') + '" stroke-width="2.2"/>'
    );

    for (i = 0; i < count; i += 1) {
      angle = -Math.PI / 2 + (Math.PI * 2 * i) / count;
      var vNum = Number(stats[keys[i].key]) || 60;
      var vr = radius * (Math.max(25, Math.min(100, vNum)) / 100);
      var vx = cx + Math.cos(angle) * vr;
      var vy = cy + Math.sin(angle) * vr;
      parts.push('<circle cx="' + vx.toFixed(1) + '" cy="' + vy.toFixed(1) + '" r="2.8" fill="#F5D79C"/>');

      var distX = radius + 28;
      var distY = radius + 17;
      var lx = cx + Math.cos(angle) * distX;
      var ly = cy + Math.sin(angle) * distY + 4;
      parts.push(
        '<text x="' + lx.toFixed(1) + '" y="' + ly.toFixed(1) +
        '" fill="#DFD2BC" font-size="11.5" font-weight="600" text-anchor="middle">' +
        keys[i].label + ' <tspan fill="#F5D79C" font-weight="700">' + vNum + '</tspan></text>'
      );
    }

    parts.push('</svg>');
    return parts.join('');
  }

  function switchPhaseView(nextPhase) {
    state.phase = nextPhase;
    $('view-quiz').hidden = nextPhase !== 'quiz';
    $('view-result').hidden = nextPhase !== 'result';
    $('app-shell').classList.toggle('is-result-mode', nextPhase === 'result');
    if (nextPhase === 'result') {
      stopTypeSpeak();
    } else {
      PLATFORM.stopCardGyro();
    }
    window.scrollTo(0, 0);
  }

  function applyCardTilt(nx, ny) {
    var sheen = $('hero-sheen-layer');
    var img = $('res-hero-img');
    if (!sheen || !img) return;
    var sx = Math.round(50 + nx * 34);
    var sy = Math.round(36 + ny * 28);
    sheen.style.setProperty('--sheen-x', sx + '%');
    sheen.style.setProperty('--sheen-y', sy + '%');
    if (!state.reducedMotion) {
      img.style.transform = 'scale(1.03) translate(' + (nx * -5).toFixed(1) + 'px,' + (ny * -4).toFixed(1) + 'px)';
    }
  }

  function renderResultView(result, opts) {
    var options = opts || {};
    state.currentResult = result;
    state.cachedPosters = null;
    state.activeCalloutText = result.hero.ally.callout;
    state.resumableQuiz = !!options.fromMidQuiz;

    var hero = result.hero;
    var faction = result.faction;

    var resumeBar = $('resume-quiz-bar');
    var restartBtn = $('btn-restart');
    if (state.resumableQuiz && state.stepIndex < DATA.QUESTIONS.length) {
      var curQ = DATA.QUESTIONS[state.stepIndex];
      $('resume-quiz-btn').textContent = '← 返回卷' + curQ.stepLabel + '继续军议';
      restartBtn.textContent = '返回卷' + curQ.stepLabel;
      resumeBar.hidden = false;
    } else {
      restartBtn.textContent = '重演乱世七局';
      resumeBar.hidden = true;
    }

    $('res-hero-img').src = hero.image;
    $('res-hero-img').alt = hero.name + '立绘';
    var st = String(hero.sealText || '乱世将星');
    // 传统汉印右起竖排：右列第 1、2 字，左列第 3、4 字
    $('res-seal-text').innerHTML =
      '<em class="seal-col"><b>' + st.charAt(2) + '</b><b>' + st.charAt(3) + '</b></em>' +
      '<em class="seal-col"><b>' + st.charAt(0) + '</b><b>' + st.charAt(1) + '</b></em>';

    var pill = $('res-faction-pill');
    pill.textContent = '【' + faction.short + '】' + hero.role;
    pill.style.color = faction.color;

    $('res-match-rate').textContent = '命格契合 ' + result.matchRate + '%';
    $('res-hero-name').textContent = hero.name;
    $('res-hero-courtesy').textContent = '字' + hero.courtesy;
    $('res-hero-moment').textContent = hero.moment;
    $('res-hero-quote').textContent = '「' + hero.quote + '」';
    $('res-hero-verdict').textContent = hero.verdict;

    $('res-radar-sub').textContent = options.isArchiveSnapshot
      ? '将星谱解锁旧档快照'
      : '融合抉择与名将底色';

    var traitsHtml = '';
    for (var t = 0; t < hero.traits.length; t += 1) {
      traitsHtml += '<span class="trait-tag">' + hero.traits[t] + '</span>';
    }
    $('res-traits-row').innerHTML = traitsHtml;

    $('res-radar-svg-wrap').innerHTML = buildRadarSvg(result.stats, faction.color);

    var allyHero = findHeroById(hero.ally.id);
    var rivalHero = findHeroById(hero.rival.id);

    $('bond-ally-img').src = allyHero.image;
    $('bond-ally-rel').textContent = '知己 · ' + hero.ally.rel;
    $('bond-ally-name').textContent = hero.ally.name;
    $('bond-ally-callout').textContent = hero.ally.callout;

    $('bond-rival-img').src = rivalHero.image;
    $('bond-rival-rel').textContent = '宿敌 · ' + hero.rival.rel;
    $('bond-rival-name').textContent = hero.rival.name;
    $('bond-rival-callout').textContent = hero.rival.callout;

    $('btn-save-album').textContent = PLATFORM.hasHostContainer()
      ? '存命卡入相册'
      : '高清战报长按存图';

    updateStorageHintText();

    var stage = $('hero-card-stage');
    stage.classList.remove('is-poised', 'is-slammed', 'is-lifted', 'is-impact');

    stopTypeSpeak();
    preloadVoiceClip('hero_' + hero.id);
    switchPhaseView('result');

    if (options.playStampCeremony && !state.reducedMotion) {
      stage.classList.add('is-poised');
      setTimeout(function () {
        stage.classList.remove('is-poised');
        stage.classList.add('is-slammed', 'is-impact');
        sfxJadeSealSlam();
        PLATFORM.hapticHeavySeal();
      }, 170);

      setTimeout(function () {
        stage.classList.remove('is-impact');
      }, 330);

      setTimeout(function () {
        if (state.phase === 'result') {
          playVoiceClip('hero_' + hero.id);
        }
      }, 580);

      setTimeout(function () {
        stage.classList.remove('is-slammed');
        stage.classList.add('is-lifted');
        if (typeof options.onStampImpact === 'function') {
          options.onStampImpact();
        }
      }, 660);
    } else {
      if (options.isArchiveSnapshot || options.playStampCeremony) {
        playVoiceClip('hero_' + hero.id);
      }
      if (typeof options.onStampImpact === 'function') {
        options.onStampImpact();
      }
    }

    if (!state.reducedMotion) {
      PLATFORM.startCardGyro(applyCardTilt);
    }

    setTimeout(function () {
      POSTER.loadLocalImage(hero.image);
      POSTER.loadLocalImage(allyHero.image);
      POSTER.loadLocalImage(rivalHero.image);
    }, 80);
  }

  function updateStorageHintText() {
    var hintEl = $('storage-hint');
    if (!hintEl) return;
    if (PLATFORM.isStoragePersistent()) {
      hintEl.textContent = '已载入本机将星谱（已点亮 ' + countUnlocked() + '/12 位三国名将）';
    } else if (!PLATFORM.hasHostContainer()) {
      hintEl.textContent = '预览环境暂存内存 · 小红书 App 内打开可持久保存将星谱';
    } else {
      hintEl.textContent = '当前客户端版本较低，记录仅本次打开有效';
    }
  }

  async function settleQuizFate() {
    var result = DATA.evaluateFate(state.choices);
    var heroId = result.hero.id;
    var wasNew = !state.unlockedMap[heroId];
    if (wasNew) {
      state.newlyUnlockedId = heroId;
    }

    var nextUnlocked = {};
    for (var k in state.unlockedMap) {
      if (Object.prototype.hasOwnProperty.call(state.unlockedMap, k)) {
        nextUnlocked[k] = state.unlockedMap[k];
      }
    }
    nextUnlocked[heroId] = {
      stats: result.stats,
      matchRate: result.matchRate
    };

    await PLATFORM.setStorageData(STORAGE_UNLOCKED_KEY, nextUnlocked);
    await PLATFORM.setStorageData(STORAGE_LAST_FATE_KEY, {
      heroId: heroId,
      stats: result.stats,
      matchRate: result.matchRate
    });

    state.choices = [];
    state.stepIndex = 0;
    state.lastEcho = '';
    state.lastVoiceKey = '';

    renderResultView(result, {
      playStampCeremony: true,
      onStampImpact: function () {
        state.unlockedMap = nextUnlocked;
        updateRosterBadge(wasNew);
        updateStorageHintText();
      }
    });
  }

  function handleChoicePick(choiceIndex, btnEl) {
    if (state.phase !== 'quiz' || state.busyAction) return;
    var q = DATA.QUESTIONS[state.stepIndex];
    if (!q || !q.options[choiceIndex]) return;

    state.busyAction = true;
    audioUnlocked = true;
    ensureAudioCtx();
    startTentAmbience();
    sfxSlipTap();
    var picked = q.options[choiceIndex];
    var stackEl = $('choices-stack');
    if (stackEl) stackEl.classList.add('has-pick');
    if (btnEl) btnEl.classList.add('is-picked');
    PLATFORM.hapticTap('medium');

    state.choices[state.stepIndex] = picked.id;
    state.lastEcho = picked.feedback;
    state.lastVoiceKey = picked.id;

    var isFinalTurn = state.stepIndex + 1 >= DATA.QUESTIONS.length;
    // 跳入下一题时立即打断上一句播报，自动切换逐字慢打并播报最新评点
    typeSpeak(picked.feedback, { speed: isFinalTurn ? 28 : 38, voiceKey: picked.id });
    if (!isFinalTurn && DATA.QUESTIONS[state.stepIndex + 1]) {
      preloadVoiceClip(DATA.QUESTIONS[state.stepIndex + 1].id + '_intro');
    }

    var panel = $('crisis-panel');
    if (!isFinalTurn) {
      advanceMarchLineOnly(state.stepIndex + 1);
      sfxBrushMarch();
      var stepDelay = state.reducedMotion ? 40 : 250;
      if (!state.reducedMotion) {
        setTimeout(function () { panel.classList.add('is-switching'); }, 130);
      }
      setTimeout(function () {
        panel.classList.remove('is-switching');
        state.stepIndex += 1;
        state.busyAction = false;
        renderQuizStep({ keepSpeech: true });
      }, stepDelay);
    } else {
      var finalDelay = state.reducedMotion ? 80 : 2400;
      if (!state.reducedMotion) {
        setTimeout(function () {
          if (settleTimer) panel.classList.add('is-switching');
        }, 2150);
      }
      settleTimer = setTimeout(function () {
        settleTimer = null;
        panel.classList.remove('is-switching');
        state.busyAction = false;
        settleQuizFate();
      }, finalDelay);
    }
  }

  function handleResumeQuiz() {
    if (!state.resumableQuiz) return;
    state.resumableQuiz = false;
    PLATFORM.hapticTap('light');
    switchPhaseView('quiz');
    renderQuizStep();
  }

  function handleRestart() {
    state.choices = [];
    state.stepIndex = 0;
    state.lastEcho = '';
    state.lastVoiceKey = '';
    state.resumableQuiz = false;
    state.newlyUnlockedId = null;
    state.busyAction = false;
    PLATFORM.setStorageData(STORAGE_LAST_FATE_KEY, null);
    PLATFORM.hapticTap('light');
    switchPhaseView('quiz');
    renderQuizStep();
  }

  async function ensurePostersGenerated() {
    if (state.cachedPosters) return state.cachedPosters;
    if (!state.currentResult) return null;
    var p1 = await POSTER.renderMainPoster(state.currentResult);
    var p2 = await POSTER.renderBondPoster(state.currentResult);
    state.cachedPosters = { main: p1, bond: p2 };
    return state.cachedPosters;
  }

  function renderPosterModalGrid() {
    var grid = $('poster-preview-grid');
    var posters = state.cachedPosters;
    if (!grid || !posters) return;

    var mode = state.posterViewMode;
    grid.classList.toggle('is-single', mode !== 'both');

    var tabs = document.querySelectorAll('#poster-tabs .poster-tab');
    for (var i = 0; i < tabs.length; i += 1) {
      var v = tabs[i].getAttribute('data-poster-view');
      if (v === mode) tabs[i].classList.add('is-active');
      else tabs[i].classList.remove('is-active');
    }

    var subEl = $('poster-modal-sub');
    if (mode === 'main') {
      if (subEl) subEl.textContent = '长按（手机）或右键（电脑）下方画卷即可保存高清图 · 小红书内一键入相册';
      grid.innerHTML =
        '<figure class="poster-preview-item" data-zoom-target="both">' +
          '<img src="' + posters.main + '" alt="本命将星五维命格卷高清大图" />' +
          '<figcaption>长按或右键图片保存高清命格卷（轻点返回双卷）</figcaption>' +
        '</figure>';
    } else if (mode === 'bond') {
      if (subEl) subEl.textContent = '长按（手机）或右键（电脑）下方画卷即可保存高清图 · 小红书内一键带图发评';
      grid.innerHTML =
        '<figure class="poster-preview-item" data-zoom-target="both">' +
          '<img src="' + posters.bond + '" alt="十三州宿命召集令高清大图" />' +
          '<figcaption>长按或右键图片保存召集令（轻点返回双卷）</figcaption>' +
        '</figure>';
    } else {
      if (subEl) subEl.textContent = '小红书内点击发笔记自动带入双图；点击任一画卷可放大检视';
      grid.innerHTML =
        '<figure class="poster-preview-item" data-zoom-target="main">' +
          '<img src="' + posters.main + '" alt="本命将星五维命格卷" />' +
          '<figcaption>卷一 · 点击放大看五维图</figcaption>' +
        '</figure>' +
        '<figure class="poster-preview-item" data-zoom-target="bond">' +
          '<img src="' + posters.bond + '" alt="十三州宿命召集令" />' +
          '<figcaption>卷二 · 点击放大看召集令</figcaption>' +
        '</figure>';
    }
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }

  function openPosterPreviewModal(posters, initialMode, subtitle, customCallout, rawFullText) {
    var hero = state.currentResult.hero;
    state.posterViewMode = initialMode || 'both';
    renderPosterModalGrid();

    if (subtitle) {
      $('poster-modal-sub').textContent = subtitle;
    }
    var calloutLine = escapeHtml(customCallout || state.activeCalloutText || hero.ally.callout);
    if (rawFullText) {
      $('share-copy-text').innerHTML =
        calloutLine + ' ' +
        '<span class="nowrap-token">#三国</span> ' +
        '<span class="nowrap-token">#历史人物测试</span> ' +
        '<span class="nowrap-token">#乱世将星录</span>';
    } else {
      $('share-copy-text').innerHTML =
        '七道三国生死局，测出我的乱世真身是' +
        '<span class="nowrap-token">【' + escapeHtml(hero.name) + '·字' + escapeHtml(hero.courtesy) + '】</span>！' +
        calloutLine + ' ' +
        '<span class="nowrap-token">#三国</span> ' +
        '<span class="nowrap-token">#历史人物测试</span> ' +
        '<span class="nowrap-token">#乱世将星录</span>';
    }
    $('poster-modal').hidden = false;
  }

  function selectAllShareCopy() {
    var el = $('share-copy-text');
    if (!el || !window.getSelection || !document.createRange) return;
    try {
      var range = document.createRange();
      range.selectNodeContents(el);
      var sel = window.getSelection();
      sel.removeAllRanges();
      sel.addRange(range);
      showToast('已选中全部随卷题词，可直接复制');
    } catch (err) {}
  }

  async function onPostNoteClick() {
    if (state.busyAction || !state.currentResult) return;
    state.busyAction = true;
    var btn = $('btn-post-note');
    var origText = btn.textContent;
    btn.disabled = true;
    btn.textContent = '正在绘制 3:4 双图战报…';
    try {
      var posters = await ensurePostersGenerated();
      var res = await PLATFORM.publishWarNote(posters.main, posters.bond, state.currentResult.hero);
      if (!res.ok) {
        openPosterPreviewModal(
          posters,
          'both',
          res.reason === 'preview_only'
            ? '小红书内点击发笔记自动带入双图；点击任一画卷可放大检视'
            : '未能直接拉起发布页，可放大检视战报图或选中题词复制'
        );
      }
    } finally {
      btn.disabled = false;
      btn.textContent = origText;
      state.busyAction = false;
    }
  }

  async function onSaveAlbumClick() {
    if (state.busyAction || !state.currentResult) return;
    state.busyAction = true;
    try {
      var posters = await ensurePostersGenerated();
      var res = await PLATFORM.saveToAlbum(posters.main);
      if (res.ok) {
        showToast('本命将星战报已存入系统相册');
      } else {
        openPosterPreviewModal(
          posters,
          'main',
          '长按（手机）或右键（电脑）下方画卷即可保存 900×1200 高清图'
        );
      }
    } finally {
      state.busyAction = false;
    }
  }

  async function onShareMyResultCommentClick() {
    if (state.busyAction || !state.currentResult) return;
    state.busyAction = true;
    var btn = $('btn-comment-callout');
    var origText = btn ? btn.textContent : '';
    if (btn) {
      btn.disabled = true;
      btn.textContent = '正在生成命格卡…';
    }
    var hero = state.currentResult.hero;
    var myComment =
      '我测出的三国本命是【' + hero.name + '·字' + hero.courtesy + '】（命格契合 ' +
      state.currentResult.matchRate + '%）！「' + hero.quote + '」来测测你的乱世真身是谁？';
    state.activeCalloutText = myComment;
    try {
      var posters = await ensurePostersGenerated();
      var res = await PLATFORM.openCommentCallout(posters.main, hero, myComment, true);
      if (!res.ok) {
        openPosterPreviewModal(
          posters,
          'main',
          '小红书 App 内点击将直接带命格图拉起评论框；预览环境可长按存图或复制评论文案',
          myComment,
          true
        );
      }
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.textContent = origText;
      }
      state.busyAction = false;
    }
  }

  async function onCommentCalloutClick(calloutOverride) {
    if (state.busyAction || !state.currentResult) return;
    state.busyAction = true;
    var hero = state.currentResult.hero;
    var chosenCallout = typeof calloutOverride === 'string' && calloutOverride ? calloutOverride : hero.ally.callout;
    state.activeCalloutText = chosenCallout;
    try {
      var posters = await ensurePostersGenerated();
      var res = await PLATFORM.openCommentCallout(posters.bond, hero, chosenCallout);
      if (!res.ok) {
        openPosterPreviewModal(
          posters,
          'bond',
          '长按（手机）或右键（电脑）下方召集令可存图 · 小红书内一键带图发评',
          chosenCallout
        );
      }
    } finally {
      state.busyAction = false;
    }
  }

  function renderRosterModal() {
    var grid = $('roster-grid');
    var unlockedCount = countUnlocked();
    $('roster-modal-sub').textContent = PLATFORM.isStoragePersistent()
      ? '已勘破 ' + unlockedCount + ' / ' + DATA.HEROES.length + ' 位三国人物 · 点击名将重温命卡'
      : '已勘破 ' + unlockedCount + ' / ' + DATA.HEROES.length + ' 位名将（浏览器预览刷新不留档 · 小红书内持久保存）';

    var html = '';
    for (var i = 0; i < DATA.HEROES.length; i += 1) {
      var h = DATA.HEROES[i];
      var fac = DATA.FACTIONS[h.faction];
      var unlocked = !!state.unlockedMap[h.id];
      if (unlocked) {
        html +=
          '<button type="button" class="roster-card" data-hero-id="' + h.id + '">' +
            (state.newlyUnlockedId === h.id ? '<span class="roster-new-tag">新识</span>' : '') +
            '<img class="roster-thumb" src="' + h.image + '" alt="' + h.name + '" />' +
            '<span class="roster-card-name">' + h.name + ' · ' + h.courtesy + '</span>' +
            '<span class="roster-card-role">【' + fac.short + '】' + h.role + '</span>' +
          '</button>';
      } else {
        html +=
          '<div class="roster-card is-locked" aria-label="未解锁武将">' +
            '<img class="roster-thumb" src="' + h.image + '" alt="" />' +
            '<span class="roster-card-name">？？？</span>' +
            '<span class="roster-card-role">【' + fac.short + '】' + h.role + '</span>' +
          '</div>';
      }
    }
    grid.innerHTML = html;
    $('roster-modal').hidden = false;
  }

  function inspectUnlockedHero(heroId) {
    var hero = findHeroById(heroId);
    var record = state.unlockedMap[heroId];
    if (!hero || !record) return;
    $('roster-modal').hidden = true;

    var hasQuizInProgress = (state.phase === 'quiz' && state.stepIndex > 0) || state.resumableQuiz;
    var savedStats = (typeof record === 'object' && record.stats) ? record.stats : hero.baseStats;
    var savedMatch = (typeof record === 'object' && record.matchRate) ? record.matchRate : 94;

    renderResultView(
      {
        hero: hero,
        faction: DATA.FACTIONS[hero.faction],
        stats: {
          ldr: savedStats.ldr,
          war: savedStats.war,
          int: savedStats.int,
          pol: savedStats.pol,
          cha: savedStats.cha
        },
        matchRate: savedMatch
      },
      {
        fromMidQuiz: hasQuizInProgress,
        isArchiveSnapshot: true
      }
    );
  }

  function bindEvents() {
    $('choices-stack').addEventListener('click', function (e) {
      var target = e.target;
      while (target && target !== this) {
        if (target.classList && target.classList.contains('choice-slat')) {
          var idx = Number(target.getAttribute('data-choice-index'));
          handleChoicePick(idx, target);
          return;
        }
        target = target.parentNode;
      }
    });

    $('sound-toggle-btn').addEventListener('click', toggleSoundMute);
    $('resume-quiz-btn').addEventListener('click', handleResumeQuiz);
    $('roster-trigger').addEventListener('click', renderRosterModal);

    // 轻触观局先生席可重新播报当前评点；首次触摸屏幕任意区域即时唤醒移动端背景氛围与首句播报
    $('chronicler-dock').addEventListener('click', function () {
      if (state.soundMuted || !currentVoiceKey) return;
      audioUnlocked = true;
      ensureAudioCtx();
      startTentAmbience();
      playVoiceClip(currentVoiceKey);
    });

    var unlockOnFirstTouch = function (e) {
      if (state.soundMuted) return;
      audioUnlocked = true;
      ensureAudioCtx();
      startTentAmbience();
      if (!voicePlayedOnce && state.phase === 'quiz' && currentVoiceKey) {
        var el = e && e.target;
        var isChoiceOrSound = false;
        while (el && el !== document) {
          if (el.id === 'sound-toggle-btn' || (el.classList && el.classList.contains('choice-slat'))) {
            isChoiceOrSound = true;
            break;
          }
          el = el.parentNode;
        }
        if (!isChoiceOrSound) {
          playVoiceClip(currentVoiceKey);
        }
      }
    };
    document.addEventListener('touchstart', unlockOnFirstTouch, { passive: true });
    document.addEventListener('pointerdown', unlockOnFirstTouch, { passive: true });
    $('roster-close-btn').addEventListener('click', function () { $('roster-modal').hidden = true; });
    $('poster-close-btn').addEventListener('click', function () { $('poster-modal').hidden = true; });

    $('roster-modal').addEventListener('click', function (e) {
      if (e.target === this) this.hidden = true;
    });
    $('poster-modal').addEventListener('click', function (e) {
      if (e.target === this) this.hidden = true;
    });

    $('poster-tabs').addEventListener('click', function (e) {
      var target = e.target;
      if (target && target.getAttribute && target.getAttribute('data-poster-view')) {
        state.posterViewMode = target.getAttribute('data-poster-view');
        renderPosterModalGrid();
      }
    });

    $('poster-preview-grid').addEventListener('click', function (e) {
      var target = e.target;
      while (target && target !== this) {
        if (target.getAttribute && target.getAttribute('data-zoom-target')) {
          state.posterViewMode = target.getAttribute('data-zoom-target');
          renderPosterModalGrid();
          return;
        }
        target = target.parentNode;
      }
    });

    $('select-copy-btn').addEventListener('click', selectAllShareCopy);

    $('roster-grid').addEventListener('click', function (e) {
      var target = e.target;
      while (target && target !== this) {
        if (target.getAttribute && target.getAttribute('data-hero-id')) {
          inspectUnlockedHero(target.getAttribute('data-hero-id'));
          return;
        }
        target = target.parentNode;
      }
    });

    $('btn-post-note').addEventListener('click', onPostNoteClick);
    $('btn-save-album').addEventListener('click', onSaveAlbumClick);
    $('btn-comment-callout').addEventListener('click', onShareMyResultCommentClick);
    $('res-hero-quote').addEventListener('click', function () {
      if (state.currentResult && !state.soundMuted) {
        audioUnlocked = true;
        playVoiceClip('hero_' + state.currentResult.hero.id);
      }
    });
    $('hero-portrait-box').addEventListener('click', function () {
      if (state.currentResult && !state.soundMuted) {
        audioUnlocked = true;
        playVoiceClip('hero_' + state.currentResult.hero.id);
      }
    });
    $('btn-restart').addEventListener('click', function () {
      if (state.resumableQuiz) {
        handleResumeQuiz();
      } else {
        handleRestart();
      }
    });

    $('bond-ally-card').addEventListener('click', function () {
      if (!state.currentResult) return;
      onCommentCalloutClick(state.currentResult.hero.ally.callout);
    });
    $('bond-rival-card').addEventListener('click', function () {
      if (!state.currentResult) return;
      onCommentCalloutClick(state.currentResult.hero.rival.callout);
    });

    var cardBox = $('hero-portrait-box');
    cardBox.addEventListener('pointermove', function (e) {
      var rect = cardBox.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      var nx = ((e.clientX - rect.left) / rect.width - 0.5) * 2;
      var ny = ((e.clientY - rect.top) / rect.height - 0.5) * 2;
      applyCardTilt(nx, ny);
    });
    cardBox.addEventListener('pointerleave', function () {
      applyCardTilt(0.4, -0.3);
    });

    document.addEventListener('visibilitychange', function () {
      if (document.hidden) {
        PLATFORM.stopCardGyro();
        stopVoiceSpeak();
        stopTentAmbience();
        if (audioCtx && audioCtx.state === 'running') {
          try { audioCtx.suspend(); } catch (err) {}
        }
      } else {
        if (!state.soundMuted && audioUnlocked && audioCtx) {
          if (audioCtx.state === 'suspended') {
            try { audioCtx.resume(); } catch (err) {}
          }
          startTentAmbience();
        }
        if (state.phase === 'result' && !state.reducedMotion) {
          PLATFORM.startCardGyro(applyCardTilt);
        }
      }
    });
  }

  async function init() {
    state.reducedMotion = checkReducedMotion();
    detectFlexGap();
    bindEvents();
    await PLATFORM.applyWindowInsets();
    initTentEmbers();

    var savedMuted = await PLATFORM.getStorageData(STORAGE_MUTED_KEY);
    if (savedMuted && (savedMuted.value === 1 || savedMuted.value === true)) {
      state.soundMuted = true;
    }
    updateSoundToggleUi();
    if (!state.soundMuted) {
      ensureAudioCtx();
      startTentAmbience();
    }

    var savedUnlocked = await PLATFORM.getStorageData(STORAGE_UNLOCKED_KEY);
    if (savedUnlocked && savedUnlocked.value && typeof savedUnlocked.value === 'object') {
      state.unlockedMap = savedUnlocked.value;
    }
    updateRosterBadge(false);

    var snap = PLATFORM.readLaunchSnapshot();
    if (snap && snap.fromCommentHero && state.unlockedMap[snap.fromCommentHero]) {
      inspectUnlockedHero(snap.fromCommentHero);
      return;
    }

    var savedLast = await PLATFORM.getStorageData(STORAGE_LAST_FATE_KEY);
    if (savedLast && savedLast.value && savedLast.value.heroId) {
      var lastHero = findHeroById(savedLast.value.heroId);
      if (lastHero) {
        var lastStats = savedLast.value.stats || lastHero.baseStats;
        renderResultView(
          {
            hero: lastHero,
            faction: DATA.FACTIONS[lastHero.faction],
            stats: {
              ldr: lastStats.ldr,
              war: lastStats.war,
              int: lastStats.int,
              pol: lastStats.pol,
              cha: lastStats.cha
            },
            matchRate: savedLast.value.matchRate || 95
          },
          { playStampCeremony: false }
        );
        return;
      }
    }

    renderQuizStep();
  }

  init();
})();
