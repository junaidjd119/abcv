(function(){var loaded=false,voice=null;
function prime(){if(voice)return;voice=new Audio("assets/audio/push-up.mp3");voice.preload="auto";voice.muted=true;
var p=voice.play();if(p)p.then(function(){voice.pause();voice.currentTime=0;voice.muted=false;}).catch(function(){voice.muted=false;});}
document.getElementById("gt3d-load").addEventListener("click",function(){if(loaded)return;loaded=true;prime();
document.getElementById("gt3d-posterwrap").classList.add("hidden");
document.getElementById("gt3d-viewport").classList.remove("hidden");
import("./exercise-viewer.js").then(function(m){m.initViewer({viewportId:"gt3d-viewport",
fallbackId:"gt3d-fallback",fallbackTextId:"gt3d-fallbackText",loadingId:"gt3d-loading",playBtnId:"gt3d-play",
scrubId:"gt3d-scrub",phaseLabelId:"gt3d-phase",repCountId:"gt3d-reps",speed05Id:"gt3d-s05",speed10Id:"gt3d-s10",
resetBtnId:"gt3d-reset",muteBtnId:"gt3d-mute",modelUrl:"assets/models/character.glb",
animationUrl:"assets/anim/push-up.json",voiceUrl:"assets/audio/push-up.mp3",voiceAudio:voice,
audioUnlocked:true,exerciseName:"Push-Up"});}).catch(function(){loaded=false;
document.getElementById("gt3d-fallbackText").textContent="The 3D animation could not be loaded. Please check your connection and tap Load 3D Animation again.";
document.getElementById("gt3d-fallback").classList.remove("hidden");
document.getElementById("gt3d-posterwrap").classList.remove("hidden");});});})();
;

/* Section4: SW registration removed. */

;

(function () {
    'use strict';

    var STORE_KEY = 'gt_workout_log_v1';
    var MAX_SESSIONS = 500;

    function el(id) { return document.getElementById(id); }

    function todayISO() {
        var d = new Date();
        var m = d.getMonth() + 1;
        var day = d.getDate();
        return d.getFullYear() + '-' + (m < 10 ? '0' + m : '' + m) + '-' + (day < 10 ? '0' + day : '' + day);
    }

    function parseISO(s) {
        var p = String(s || '').split('-');
        if (p.length !== 3) return null;
        var d = new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2]));
        return isNaN(d.getTime()) ? null : d;
    }

    function fmtDate(s) {
        var d = parseISO(s);
        if (!d) return String(s);
        var months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
        return months[d.getMonth()] + ' ' + d.getDate() + ', ' + d.getFullYear();
    }

    function fmtNum(n) { return Math.round(n).toLocaleString('en-US'); }

    function loadStore() {
        try {
            var raw = window.localStorage.getItem(STORE_KEY);
            if (!raw) return { sessions: [] };
            var data = JSON.parse(raw);
            if (!data || !Array.isArray(data.sessions)) return { sessions: [] };
            return data;
        } catch (e) { return { sessions: [] }; }
    }

    function saveStore(store) {
        try { window.localStorage.setItem(STORE_KEY, JSON.stringify(store)); } catch (e) { /* private mode */ }
    }

    function sessionVolume(session) {
        var total = 0;
        session.sets.forEach(function (s) { total += s.reps * s.weight; });
        return total;
    }

    /* ---------- set rows ---------- */
    var setsList = el('sets-list');

    function renumberSets() {
        var rows = setsList.querySelectorAll('.set-row');
        rows.forEach(function (row, i) {
            var num = row.querySelector('.set-num');
            if (num) num.textContent = 'Set ' + (i + 1);
        });
    }

    function addSetRow(reps, weight) {
        var row = document.createElement('div');
        row.className = 'set-row';
        row.innerHTML =
            '<span class="set-num"></span>' +
            '<div><label>Reps<input type="number" class="set-reps" min="1" step="1" inputmode="numeric"></label></div>' +
            '<div><label>Weight (kg)<input type="number" class="set-weight" min="0" step="0.5" inputmode="decimal"></label></div>' +
            '<button type="button" class="set-remove" aria-label="Remove set">&times;</button>';
        var repsInput = row.querySelector('.set-reps');
        var weightInput = row.querySelector('.set-weight');
        if (reps !== undefined && reps !== null && reps !== '') repsInput.value = reps;
        if (weight !== undefined && weight !== null && weight !== '') weightInput.value = weight;
        row.querySelector('.set-remove').addEventListener('click', function () {
            if (setsList.querySelectorAll('.set-row').length <= 1) {
                repsInput.value = '';
                weightInput.value = '';
                return;
            }
            row.remove();
            renumberSets();
        });
        setsList.appendChild(row);
        renumberSets();
    }

    function collectSets() {
        var rows = setsList.querySelectorAll('.set-row');
        var sets = [];
        for (var i = 0; i < rows.length; i++) {
            var reps = parseInt(rows[i].querySelector('.set-reps').value, 10);
            var weight = parseFloat(rows[i].querySelector('.set-weight').value);
            if (isNaN(reps) || reps < 1) return { error: 'Set ' + (i + 1) + ': enter reps of 1 or more.' };
            if (isNaN(weight) || weight < 0) return { error: 'Set ' + (i + 1) + ': enter a weight of 0 kg or more.' };
            sets.push({ reps: reps, weight: weight });
        }
        if (!sets.length) return { error: 'Add at least one set.' };
        return { sets: sets };
    }

    function setMsg(text, ok) {
        var m = el('form-msg');
        m.textContent = text;
        m.className = 'form-msg ' + (ok ? 'ok' : 'err');
    }

    /* ---------- save ---------- */
    function saveWorkout() {
        var exercise = el('exercise-name').value.trim();
        var date = el('log-date').value;
        if (!exercise) { setMsg('Enter an exercise name.', false); el('exercise-name').focus(); return; }
        if (!parseISO(date)) { setMsg('Pick a valid date.', false); el('log-date').focus(); return; }
        var collected = collectSets();
        if (collected.error) { setMsg(collected.error, false); return; }
        var store = loadStore();
        var session = { id: Date.now(), date: date, exercise: exercise, sets: collected.sets };
        store.sessions.push(session);
        if (store.sessions.length > MAX_SESSIONS) store.sessions = store.sessions.slice(-MAX_SESSIONS);
        saveStore(store);
        render();
        setsList.innerHTML = '';
        addSetRow();
        setMsg('Saved: ' + exercise + ' — ' + collected.sets.length + ' set' + (collected.sets.length === 1 ? '' : 's') + ', ' + fmtNum(sessionVolume(session)) + ' kg total.', true);
    }

    /* ---------- PRs ---------- */
    function computePRs(sessions) {
        var prs = {};
        sessions.forEach(function (session) {
            session.sets.forEach(function (set) {
                var cur = prs[session.exercise];
                if (!cur || set.weight > cur.weight ||
                    (set.weight === cur.weight && set.reps > cur.reps) ||
                    (set.weight === cur.weight && set.reps === cur.reps && session.date > cur.date)) {
                    prs[session.exercise] = { weight: set.weight, reps: set.reps, date: session.date };
                }
            });
        });
        return prs;
    }

    /* ---------- render ---------- */
    function renderStats(store) {
        var total = 0;
        var weekTotal = 0;
        var today = parseISO(todayISO());
        var weekAgo = new Date(today.getTime() - 6 * 24 * 60 * 60 * 1000);
        store.sessions.forEach(function (s) {
            var v = sessionVolume(s);
            total += v;
            var d = parseISO(s.date);
            if (d && d >= weekAgo && d <= today) weekTotal += v;
        });
        var prs = computePRs(store.sessions);
        el('stat-total-volume').textContent = fmtNum(total) + ' kg';
        el('stat-workouts').textContent = String(store.sessions.length);
        el('stat-prs').textContent = String(Object.keys(prs).length);
        el('stat-week-volume').textContent = fmtNum(weekTotal) + ' kg';
    }

    function renderGraph(store) {
        var graph = el('week-graph');
        graph.innerHTML = '';
        var days = [];
        var today = parseISO(todayISO());
        var max = 0;
        var weekSessions = 0;
        for (var i = 6; i >= 0; i--) {
            var d = new Date(today.getTime() - i * 24 * 60 * 60 * 1000);
            var iso = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
            var vol = 0;
            store.sessions.forEach(function (s) {
                if (s.date === iso) { vol += sessionVolume(s); weekSessions++; }
            });
            if (vol > max) max = vol;
            days.push({ iso: iso, date: d, volume: vol });
        }
        var weekdays = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
        days.forEach(function (day) {
            var col = document.createElement('div');
            col.className = 'bar-col';
            var value = document.createElement('span');
            value.className = 'bar-value';
            value.textContent = day.volume > 0 ? fmtNum(day.volume) : '';
            var bar = document.createElement('div');
            bar.className = 'bar';
            bar.style.height = (day.volume > 0 ? Math.max(3, Math.round(day.volume / (max || 1) * 120)) : 2) + 'px';
            var label = document.createElement('span');
            label.className = 'bar-label';
            label.textContent = weekdays[day.date.getDay()] + ' ' + day.date.getDate();
            col.appendChild(value);
            col.appendChild(bar);
            col.appendChild(label);
            graph.appendChild(col);
        });
        el('week-note').textContent = weekSessions > 0
            ? 'Total this week: ' + fmtNum(days.reduce(function (a, d) { return a + d.volume; }, 0)) + ' kg across ' + weekSessions + ' session' + (weekSessions === 1 ? '' : 's') + '.'
            : 'No workouts logged in the last 7 days yet.';
    }

    function renderPRs(store) {
        var prs = computePRs(store.sessions);
        var list = el('pr-list');
        list.innerHTML = '';
        var names = Object.keys(prs).sort(function (a, b) { return a.localeCompare(b); });
        if (!names.length) {
            el('pr-note').textContent = 'No personal records yet — log your first workout above.';
            return;
        }
        el('pr-note').textContent = '';
        var table = document.createElement('table');
        table.className = 'pr-table';
        var thead = document.createElement('thead');
        var headRow = document.createElement('tr');
        ['Exercise', 'Best weight', 'Reps', 'Date'].forEach(function (h) {
            var th = document.createElement('th');
            th.textContent = h;
            headRow.appendChild(th);
        });
        thead.appendChild(headRow);
        table.appendChild(thead);
        var tbody = document.createElement('tbody');
        names.forEach(function (name) {
            var pr = prs[name];
            var tr = document.createElement('tr');
            [[name], [pr.weight + ' kg'], [String(pr.reps)], [fmtDate(pr.date)]].forEach(function (cell) {
                var td = document.createElement('td');
                td.textContent = cell[0];
                tr.appendChild(td);
            });
            tbody.appendChild(tr);
        });
        table.appendChild(tbody);
        list.appendChild(table);
    }

    function renderHistory(store) {
        var list = el('history-list');
        list.innerHTML = '';
        var sessions = store.sessions.slice().sort(function (a, b) {
            if (a.date !== b.date) return a.date < b.date ? 1 : -1;
            return b.id - a.id;
        });
        if (!sessions.length) {
            el('history-note').textContent = 'No workouts logged yet — log your first workout above.';
            return;
        }
        el('history-note').textContent = 'Showing ' + sessions.length + ' session' + (sessions.length === 1 ? '' : 's') + ', newest first.';
        sessions.forEach(function (session) {
            var item = document.createElement('div');
            item.className = 'history-item';
            var h3 = document.createElement('h3');
            h3.textContent = session.exercise;
            var meta = document.createElement('div');
            meta.className = 'history-meta';
            var dateSpan = document.createElement('span');
            dateSpan.textContent = fmtDate(session.date);
            var setsSpan = document.createElement('span');
            setsSpan.textContent = session.sets.length + ' set' + (session.sets.length === 1 ? '' : 's');
            var volSpan = document.createElement('span');
            volSpan.textContent = fmtNum(sessionVolume(session)) + ' kg total';
            meta.appendChild(dateSpan);
            meta.appendChild(setsSpan);
            meta.appendChild(volSpan);
            var ul = document.createElement('ul');
            ul.className = 'session-sets';
            session.sets.forEach(function (set, i) {
                var li = document.createElement('li');
                li.textContent = 'Set ' + (i + 1) + ': ' + set.reps + ' reps × ' + set.weight + ' kg';
                ul.appendChild(li);
            });
            var del = document.createElement('button');
            del.type = 'button';
            del.className = 'btn-outline';
            del.style.cssText = 'margin-top:10px;padding:6px 16px;font-size:0.9rem;';
            del.textContent = 'Delete';
            del.addEventListener('click', function () {
                if (!window.confirm('Delete this logged workout (' + session.exercise + ', ' + fmtDate(session.date) + ')?')) return;
                var s2 = loadStore();
                s2.sessions = s2.sessions.filter(function (x) { return x.id !== session.id; });
                saveStore(s2);
                render();
            });
            item.appendChild(h3);
            item.appendChild(meta);
            item.appendChild(ul);
            item.appendChild(del);
            list.appendChild(item);
        });
    }

    function render() {
        var store = loadStore();
        renderStats(store);
        renderGraph(store);
        renderPRs(store);
        renderHistory(store);
    }

    /* ---------- CSV export / clear ---------- */
    function csvCell(v) {
        v = String(v);
        return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v;
    }

    function exportCSV() {
        var store = loadStore();
        if (!store.sessions.length) { window.alert('Nothing to export yet — log a workout first.'); return; }
        var lines = ['Date,Exercise,Set,Reps,Weight (kg),Volume (kg)'];
        store.sessions.forEach(function (s) {
            s.sets.forEach(function (set, i) {
                lines.push([s.date, csvCell(s.exercise), i + 1, set.reps, set.weight, set.reps * set.weight].join(','));
            });
        });
        var blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8' });
        var a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = 'gymtranning-workout-log.csv';
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
    }

    function clearAll() {
        if (!window.confirm('Delete your entire workout log saved in this browser? This cannot be undone.')) return;
        try { window.localStorage.removeItem(STORE_KEY); } catch (e) { /* private mode */ }
        render();
        setMsg('', true);
    }

    /* ---------- init ---------- */
    el('log-date').value = todayISO();
    addSetRow();
    el('add-set-btn').addEventListener('click', function () { addSetRow(); });
    el('save-workout-btn').addEventListener('click', saveWorkout);
    el('export-csv-btn').addEventListener('click', exportCSV);
    el('clear-data-btn').addEventListener('click', clearAll);
    render();
})();
