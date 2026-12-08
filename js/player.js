/* =========================================================
 * player.js —— 受控视频播放器
 * 规则：禁止拖动/快进进度条（只允许按已观看位置续播），允许倍速；不提供下载入口。
 * ========================================================= */
(function () {
  'use strict';
  var LP = (window.LP = window.LP || {});

  LP.player = {
    create: function (host, opt) {
      opt = opt || {};
      var startAt = Math.max(0, Number(opt.startAt) || 0);
      var maxWatched = startAt;
      var duration = 0;
      var snapping = false;
      var probing = false;
      var lastReport = 0;
      var destroyed = false;
      var objectUrl = null;

      host.innerHTML =
        '<div class="player-box">' +
        '<video playsinline preload="metadata" disableremoteplayback></video>' +
        '<div class="pctrl">' +
        '<button class="play" data-role="play" title="播放/暂停">▶</button>' +
        '<div class="bar"><b data-role="buf"></b><i data-role="prog"></i></div>' +
        '<span class="time" data-role="time">00:00 / 00:00</span>' +
        '<select data-role="rate" title="播放倍速">' +
        '<option value="0.5">0.5x</option><option value="0.75">0.75x</option><option value="1" selected>1.0x</option>' +
        '<option value="1.25">1.25x</option><option value="1.5">1.5x</option><option value="2">2.0x</option>' +
        '</select>' +
        '<span class="lock">🔒 进度不可拖动</span>' +
        '</div></div>' +
        '<div class="player-note">本课程视频仅支持在线学习：进度条不可拖动或快进，可调整播放倍速。</div>';

      var box = host.querySelector('.player-box');
      var video = host.querySelector('video');
      var btnPlay = host.querySelector('[data-role=play]');
      var prog = host.querySelector('[data-role=prog]');
      var buf = host.querySelector('[data-role=buf]');
      var timeEl = host.querySelector('[data-role=time]');
      var rateSel = host.querySelector('[data-role=rate]');

      video.controls = false;
      video.setAttribute('controlsList', 'nodownload noplaybackrate');
      video.disablePictureInPicture = true;

      function render() {
        var pct = duration > 0 ? Math.min(100, (video.currentTime / duration) * 100) : 0;
        prog.style.width = pct + '%';
        var b = video.buffered;
        if (b && b.length && duration > 0) {
          buf.style.width = Math.min(100, (b.end(b.length - 1) / duration) * 100) + '%';
        }
        timeEl.textContent = LP.fmtDuration(video.currentTime) + ' / ' + LP.fmtDuration(duration);
        btnPlay.textContent = video.paused ? '▶' : '❚❚';
      }

      function report(force) {
        var now = Date.now();
        if (!force && now - lastReport < 2000) return;
        lastReport = now;
        if (typeof opt.onProgress === 'function') opt.onProgress(video.currentTime, maxWatched, duration);
      }

      function toggle() {
        if (video.paused) {
          var p = video.play();
          if (p && p.catch) p.catch(function () {});
        } else {
          video.pause();
        }
      }

      btnPlay.addEventListener('click', toggle);
      video.addEventListener('click', toggle);

      /* 拦截一切跳转：只允许回到已观看位置 */
      video.addEventListener('seeking', function () {
        if (snapping || probing) return;
        if (video.currentTime > maxWatched + 0.6) {
          snapping = true;
          try { video.currentTime = maxWatched; } catch (e) {}
          setTimeout(function () { snapping = false; }, 150);
        }
      });

      video.addEventListener('timeupdate', function () {
        if (!video.seeking && video.currentTime <= maxWatched + 1.5) {
          if (video.currentTime > maxWatched) maxWatched = video.currentTime;
        }
        render();
        report(false);
        if (typeof opt.onTick === 'function') opt.onTick(video.currentTime, maxWatched, duration);
      });

      video.addEventListener('loadedmetadata', function () {
        if (!isFinite(video.duration)) {
          /* 部分 WebM 无时长元数据：临时探测真实时长（此阶段放行跳转） */
          probing = true;
          var timer = setTimeout(function () {
            probing = false;
            duration = isFinite(video.duration) ? video.duration : 0;
            render();
            if (typeof opt.onDuration === 'function') opt.onDuration(duration);
          }, 4000);
          video.addEventListener('timeupdate', function onT() {
            video.removeEventListener('timeupdate', onT);
            clearTimeout(timer);
            probing = false;
            duration = isFinite(video.duration) ? video.duration : 0;
            snapping = true;
            try { video.currentTime = startAt; } catch (e) {}
            setTimeout(function () { snapping = false; render(); }, 150);
            if (typeof opt.onDuration === 'function') opt.onDuration(duration);
          });
          try { video.currentTime = 1e101; } catch (e) { clearTimeout(timer); probing = false; }
          return;
        }
        duration = video.duration;
        if (startAt > 0 && startAt < duration) {
          snapping = true;
          try { video.currentTime = startAt; } catch (e) {}
          setTimeout(function () { snapping = false; }, 200);
        }
        render();
        if (typeof opt.onDuration === 'function') opt.onDuration(duration);
      });

      video.addEventListener('play', render);
      video.addEventListener('pause', function () { render(); report(true); });
      video.addEventListener('ratechange', function () { rateSel.value = String(video.playbackRate); });
      video.addEventListener('ended', function () {
        maxWatched = duration || maxWatched;
        render();
        if (typeof opt.onProgress === 'function') opt.onProgress(duration, maxWatched, duration);
        if (typeof opt.onEnded === 'function') opt.onEnded();
      });

      rateSel.addEventListener('change', function () {
        video.playbackRate = Number(rateSel.value) || 1;
      });

      /* 屏蔽右键、拖拽与键盘快进 */
      ['contextmenu', 'dragstart'].forEach(function (ev) {
        box.addEventListener(ev, function (e) { e.preventDefault(); });
      });
      box.setAttribute('tabindex', '-1');
      box.addEventListener('keydown', function (e) {
        var k = e.key;
        if (k === 'ArrowLeft' || k === 'ArrowRight' || k === 'Home' || k === 'End' ||
            k === 'ArrowUp' || k === 'ArrowDown' || /^[0-9]$/.test(k)) {
          e.preventDefault();
        }
      });

      var api = {
        video: video,
        getMaxWatched: function () { return maxWatched; },
        destroy: function () {
          destroyed = true;
          try { video.pause(); } catch (e) {}
          video.removeAttribute('src');
          try { video.load(); } catch (e) {}
          if (objectUrl) { try { URL.revokeObjectURL(objectUrl); } catch (e) {} objectUrl = null; }
          host.innerHTML = '';
        }
      };

      LP.files.url(opt.fileId).then(function (url) {
        if (destroyed) { URL.revokeObjectURL(url); return; }
        objectUrl = url;
        video.src = url;
      }).catch(function (e) {
        if (destroyed) return;
        host.innerHTML = '<div class="banner danger">视频加载失败：' + LP.esc(e.message || '文件不存在') + '</div>';
      });

      return api;
    }
  };
})();
