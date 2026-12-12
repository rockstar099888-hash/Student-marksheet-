/* Front end logic: three views (sign in, faculty portal, student result). Works with either API. */
(function () {
  var $ = function (id) { return document.getElementById(id); };
  var SUBJECTS = ['Maths', 'Physics', 'Java'];
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var students = [], highlight = null, captchaId = '';

  function esc(t) { var d = document.createElement('div'); d.textContent = t; return d.innerHTML; }
  function say(el, text, cls) { el.textContent = text; el.className = cls || ''; }

  function show(id) {
    ['v-login', 'v-faculty', 'v-student'].forEach(function (v) {
      var el = $(v);
      el.hidden = v !== id;
      el.classList.remove('enter');
      if (v === id) { void el.offsetWidth; el.classList.add('enter'); }
    });
    window.scrollTo(0, 0);
  }

  if (API.mode === 'preview') {
    var n = $('preview-note');
    n.hidden = false;
    n.textContent = 'Preview version: data stays in this browser. The downloadable project runs the same pages on a Java server.';
    n.style.cssText = 'background:#f2b705;color:#0a1d47;font-size:13px;font-weight:600;text-align:center;padding:6px 12px';
  }

  /* ---------- page 1: tabs ---------- */
  function setRole(role) {
    var fac = role === 'faculty';
    $('tab-faculty').setAttribute('aria-selected', fac);
    $('tab-student').setAttribute('aria-selected', !fac);
    $('tab-ind').classList.toggle('right', !fac);
    $('faculty-form').hidden = !fac;
    $('student-form').hidden = fac;
    say($('login-msg'), '');
    if (!fac) loadCaptcha();
  }
  $('tab-faculty').addEventListener('click', function () { setRole('faculty'); });
  $('tab-student').addEventListener('click', function () { setRole('student'); });

  function loadCaptcha() {
    API.captcha().then(function (c) {
      captchaId = c.id;
      $('captcha-img').innerHTML = c.svg;       // SVG drawn by our own back end
      $('captcha').value = '';
    }).catch(function (e) { say($('login-msg'), 'Could not load captcha: ' + e.message, 'err'); });
  }
  $('captcha-new').addEventListener('click', loadCaptcha);

  function busy(btn, on, label) { btn.disabled = on; if (label) btn.textContent = label; }

  /* ---------- faculty sign in ---------- */
  $('faculty-form').addEventListener('submit', function (e) {
    e.preventDefault();
    var b = $('f-go');
    busy(b, true, 'Signing in...');
    API.facultyLogin($('f-id').value.trim(), $('f-pw').value)
      .then(function () { return API.list(); })
      .then(function (list) {
        students = list; highlight = null;
        $('f-pw').value = ''; say($('login-msg'), '');
        renderFaculty(true); show('v-faculty');
      })
      .catch(function (err) { say($('login-msg'), err.message, 'err'); })
      .then(function () { busy(b, false, 'Sign in as faculty'); });
  });

  /* ---------- student sign in ---------- */
  $('student-form').addEventListener('submit', function (e) {
    e.preventDefault();
    var b = $('s-go');
    busy(b, true, 'Checking...');
    API.studentLogin({
      usn: $('s-usn').value, name: $('s-name').value, captchaId: captchaId, captcha: $('captcha').value
    }).then(function (st) {
      say($('login-msg'), '');
      renderStudent(st); show('v-student'); animateResult(st);
    }).catch(function (err) {
      say($('login-msg'), err.message, 'err');
      loadCaptcha();                          // captcha is single-use
    }).then(function () { busy(b, false, 'View my result'); });
  });

  /* ---------- page 2: faculty portal ---------- */
  function countTo(el, value, decimals, suffix) {
    if (reduce) { el.textContent = value.toFixed(decimals) + suffix; return; }
    var t0 = null;
    function step(t) {
      if (t0 === null) t0 = t;
      var p = Math.min((t - t0) / 800, 1), eased = 1 - Math.pow(1 - p, 3);
      el.textContent = (value * eased).toFixed(decimals) + suffix;
      if (p < 1) requestAnimationFrame(step);
    }
    requestAnimationFrame(step);
  }

  function topper() {
    var best = null;
    students.forEach(function (s) { if (!best || s.total > best.total) best = s; });
    return best;
  }

  function renderFaculty(animate) {
    var q = $('q').value.trim().toLowerCase();
    var list = students.filter(function (s) {
      return !q || s.usn.toLowerCase().indexOf(q) > -1 || s.name.toLowerCase().indexOf(q) > -1;
    });
    var rows = $('rows');
    if (!list.length) {
      rows.innerHTML = '<tr><td class="empty" colspan="9">' +
        (students.length ? 'No student matches that search.' : 'No students yet. Add the first one above.') + '</td></tr>';
    } else {
      rows.innerHTML = list.map(function (s, i) {
        return '<tr class="' + (animate ? 'in ' : '') + (s === highlight ? 'top' : '') + '" style="--i:' + i + '">' +
          '<td>' + esc(s.name) + '</td><td>' + esc(s.usn) + '</td>' +
          s.marks.map(function (m) { return '<td class="n">' + m + '</td>'; }).join('') +
          '<td class="n">' + s.total + '</td><td class="n">' + s.percentage.toFixed(1) + '</td>' +
          '<td><span class="g ' + s.grade + '" title="' + esc(s.remark) + '">' + s.grade + '</span></td>' +
          '<td><button type="button" class="btn ghost small" data-usn="' + esc(s.usn) + '" aria-label="Delete ' + esc(s.name) + '">Delete</button></td></tr>';
      }).join('');
    }
    var avg = students.length ? students.reduce(function (a, s) { return a + s.percentage; }, 0) / students.length : 0;
    var passed = students.filter(function (s) { return s.grade !== 'F'; }).length;
    var t = topper();
    $('stats').innerHTML =
      '<div class="stat" style="--i:0"><b data-n="' + students.length + '">0</b><span>Students</span></div>' +
      '<div class="stat" style="--i:1"><b data-n="' + avg.toFixed(1) + '" data-s="%" data-d="1">0</b><span>Class average</span></div>' +
      '<div class="stat" style="--i:2"><b data-n="' + passed + '">0</b><span>Passed</span></div>' +
      '<div class="stat" style="--i:3"><b>' + (t ? esc(t.name) : '-') + '</b><span>Topper</span></div>';
    Array.prototype.forEach.call($('stats').querySelectorAll('b[data-n]'), function (b) {
      countTo(b, parseFloat(b.getAttribute('data-n')), parseInt(b.getAttribute('data-d') || '0', 10), b.getAttribute('data-s') || '');
    });
  }

  function refresh(animate) {
    return API.list().then(function (l) { students = l; renderFaculty(animate); });
  }

  $('add-form').addEventListener('submit', function (e) {
    e.preventDefault();
    var msg = $('add-msg'), usn = $('a-usn').value.trim();
    API.add($('a-name').value, usn, [$('a-m0').value, $('a-m1').value, $('a-m2').value])
      .then(function (r) {
        $('add-form').reset();
        say(msg, r.student.name + ' added. Grade ' + r.student.grade + '.', 'ok');
        return refresh(false);
      })
      .catch(function (err) { say(msg, err.message, 'err'); });
  });

  $('q').addEventListener('input', function () { renderFaculty(false); });
  $('topper-btn').addEventListener('click', function () {
    var t = topper();
    if (!t) { say($('add-msg'), 'No students yet.', 'err'); return; }
    highlight = t; $('q').value = ''; renderFaculty(false);
    say($('add-msg'), 'Topper: ' + t.name + ' with ' + t.total + ' / ' + (SUBJECTS.length * 100) + '.', 'ok');
  });
  $('rows').addEventListener('click', function (e) {
    var usn = e.target.getAttribute && e.target.getAttribute('data-usn');
    if (!usn) return;
    API.remove(usn).then(function () { highlight = null; say($('add-msg'), 'Student removed.', 'ok'); return refresh(false); })
      .catch(function (err) { say($('add-msg'), err.message, 'err'); });
  });
  $('f-out').addEventListener('click', function () {
    API.facultyLogout(); students = []; highlight = null;
    $('f-id').value = ''; $('q').value = '';
    setRole('faculty'); show('v-login');
  });

  /* ---------- page 3: student result ---------- */
  function renderStudent(s) {
    var pass = s.grade !== 'F';
    $('result').innerHTML =
      '<div class="ring"><svg viewBox="0 0 200 200" aria-hidden="true"><circle class="track" cx="100" cy="100" r="86"/>' +
      '<circle class="val" id="ring-val" cx="100" cy="100" r="86"/></svg>' +
      '<div class="ring-mid"><span class="big">' + esc(s.grade) + '</span><small>' + esc(s.remark) + '</small></div></div>' +
      '<div class="who"><h3>' + esc(s.name) + '</h3><p class="meta">USN ' + esc(s.usn) + '</p>' +
      s.marks.map(function (m, i) {
        return '<div class="sub-row"><span class="nm">' + SUBJECTS[i] + '</span><div class="meter"><i data-w="' + m + '"></i></div><span class="mk">' + m + '/100</span></div>';
      }).join('') +
      '<div class="sum"><span class="chip">Total ' + s.total + ' / ' + (SUBJECTS.length * 100) + '</span>' +
      '<span class="chip">' + s.percentage.toFixed(2) + '%</span>' +
      '<span class="chip ' + (pass ? 'pass' : 'fail') + '">' + (pass ? 'Pass' : 'Fail') + '</span></div></div>';
  }
  function animateResult(s) {
    var C = 540.4;
    requestAnimationFrame(function () { requestAnimationFrame(function () {
      $('ring-val').style.strokeDashoffset = String(C * (1 - s.percentage / 100));
      Array.prototype.forEach.call(document.querySelectorAll('.meter i'), function (i) { i.style.width = i.getAttribute('data-w') + '%'; });
    }); });
  }
  $('s-out').addEventListener('click', function () {
    $('result').innerHTML = ''; $('s-usn').value = ''; $('s-name').value = '';
    setRole('student'); show('v-login');
  });
})();
