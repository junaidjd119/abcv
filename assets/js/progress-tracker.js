(function(){var loaded=false,voice=null;
function prime(){if(voice)return;voice=new Audio("assets/audio/dumbbell-bench-press.mp3");voice.preload="auto";voice.muted=true;
var p=voice.play();if(p)p.then(function(){voice.pause();voice.currentTime=0;voice.muted=false;}).catch(function(){voice.muted=false;});}
document.getElementById("gt3d-load").addEventListener("click",function(){if(loaded)return;loaded=true;prime();
document.getElementById("gt3d-posterwrap").classList.add("hidden");
document.getElementById("gt3d-viewport").classList.remove("hidden");
import("./exercise-viewer.js").then(function(m){m.initViewer({viewportId:"gt3d-viewport",
fallbackId:"gt3d-fallback",fallbackTextId:"gt3d-fallbackText",loadingId:"gt3d-loading",playBtnId:"gt3d-play",
scrubId:"gt3d-scrub",phaseLabelId:"gt3d-phase",repCountId:"gt3d-reps",speed05Id:"gt3d-s05",speed10Id:"gt3d-s10",
resetBtnId:"gt3d-reset",muteBtnId:"gt3d-mute",modelUrl:"assets/models/character.glb",
animationUrl:"assets/anim/dumbbell-bench-press.json",voiceUrl:"assets/audio/dumbbell-bench-press.mp3",voiceAudio:voice,
audioUnlocked:true,exerciseName:"Dumbbell Bench Press"});}).catch(function(){loaded=false;
document.getElementById("gt3d-fallbackText").textContent="The 3D animation could not be loaded. Please check your connection and tap Load 3D Animation again.";
document.getElementById("gt3d-fallback").classList.remove("hidden");
document.getElementById("gt3d-posterwrap").classList.remove("hidden");});});})();
;



;

/*
 * Progress Tracker — reads ONLY the localStorage keys written by
 * workoutplanner.html. Key reference (workoutplanner.html, main b9799ba1):
 *   gt_user_xp         line 2200 (read) / 2218 (write) — plain integer string
 *   gt_workout_history line 2694 (read) / 2701 (write) — JSON array, max 5,
 *                      entries { title, goal, date } (date = locale string)
 *   gt_custom_routine  line 2249 (write) / 2707, 2751, 2775 (read) — JSON
 *                      { title, meta, days: [{ title, data: [exercise] }] }
 *   gt_note_<day>_<ex> line 2384 (key builder) / 2385-2386 — plain strings
 * Level rule (planner lines 2202, 2222-2223): level = floor(XP / 100) + 1.
 * XP rule (planner lines 2606-2608): 10 XP per completed set on End.
 * History is written when a plan is GENERATED (line 2372 saveToHistory),
 * not when a workout is finished. The planner stores no per-day XP, no
 * per-session set counts and no completion dates, so none are shown here.
 */
(function () {
    'use strict';

    function safeGet(key) {
        try { return window.localStorage.getItem(key); }
        catch (e) { return null; }
    }

    function safeParseJSON(raw, fallback) {
        if (!raw) return fallback;
        try {
            var parsed = JSON.parse(raw);
            return parsed === null || parsed === undefined ? fallback : parsed;
        } catch (e) { return fallback; }
    }

    function readXP() {
        var raw = safeGet('gt_user_xp');
        var xp = parseInt(raw, 10);
        return isNaN(xp) || xp < 0 ? 0 : xp;
    }

    function readHistory() {
        var history = safeParseJSON(safeGet('gt_workout_history'), []);
        if (!Array.isArray(history)) return [];
        return history.filter(function (h) {
            return h && typeof h === 'object' && typeof h.title === 'string';
        });
    }

    function readRoutine() {
        var routine = safeParseJSON(safeGet('gt_custom_routine'), null);
        if (!routine || typeof routine !== 'object' || typeof routine.title !== 'string') return null;
        if (!Array.isArray(routine.days)) routine.days = [];
        return routine;
    }

    function countNotes() {
        var count = 0;
        try {
            for (var i = 0; i < window.localStorage.length; i++) {
                var key = window.localStorage.key(i);
                if (key && /^gt_note_\d+_\d+$/.test(key) && window.localStorage.getItem(key)) count++;
            }
        } catch (e) { /* private mode: notes unreadable */ }
        return count;
    }

    /* Streak: consecutive calendar days among the stored plan dates.
     * Dates are locale strings (planner line 2696:
     * new Date().toLocaleDateString()), so some may not parse back in a
     * different browser locale — unparseable dates are ignored, and if
     * none parse the streak is reported as unknown instead of guessed. */
    function computeStreak(history) {
        var dayStarts = [];
        var seen = {};
        history.forEach(function (h) {
            if (!h.date) return;
            var t = Date.parse(h.date);
            if (isNaN(t)) return;
            var d = new Date(t);
            var dayStart = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
            if (!seen[dayStart]) { seen[dayStart] = true; dayStarts.push(dayStart); }
        });
        if (dayStarts.length === 0) return { streak: null, parseable: 0, total: history.length };
        dayStarts.sort(function (a, b) { return b - a; });
        var oneDay = 24 * 60 * 60 * 1000;
        var today = new Date();
        var todayStart = new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime();
        var cursor = dayStarts[0];
        /* The most recent plan day must be today or yesterday for a live streak. */
        if (todayStart - cursor > oneDay) return { streak: 0, parseable: dayStarts.length, total: history.length };
        var streak = 0;
        var i = 0;
        while (i < dayStarts.length && cursor - dayStarts[i] <= 0) {
            streak++;
            cursor -= oneDay;
            i++;
            if (i < dayStarts.length && dayStarts[i] !== cursor) break;
            if (i < dayStarts.length && dayStarts[i] === cursor) continue;
            /* Next stored day is not the next consecutive day: streak ends. */
            if (i < dayStarts.length) break;
        }
        return { streak: streak, parseable: dayStarts.length, total: history.length };
    }

    function el(id) { return document.getElementById(id); }

    function renderRoutine(routine) {
        var card = el('routine-card');
        card.innerHTML = '';
        if (!routine) {
            var p = document.createElement('p');
            p.textContent = 'No routine saved yet. Generate a plan in the Workout Planner and it will appear here.';
            card.appendChild(p);
            el('stat-sets').textContent = '–';
            el('stat-routine-note').textContent = 'No saved routine yet.';
            return;
        }
        var totalEx = 0, totalSets = 0;
        routine.days.forEach(function (day) {
            if (!Array.isArray(day.data)) return;
            totalEx += day.data.length;
            day.data.forEach(function (ex) { totalSets += parseInt(ex.sets, 10) || 0; });
        });
        /* Same formulas as the planner: ~2.5 min per set (line 2380) and
         * difficulty from average sets per day (updateStatsDashboard). */
        var estMinutes = Math.round(totalSets * 2.5);
        var avgSets = totalSets / (routine.days.length || 1);
        var difficulty = avgSets >= 20 ? 'Hard' : (avgSets >= 12 ? 'Medium' : 'Easy');
        var meta = (routine.meta && typeof routine.meta === 'object') ? routine.meta : {};

        var title = document.createElement('h3');
        title.textContent = routine.title;
        card.appendChild(title);

        var metaLine = document.createElement('div');
        metaLine.className = 'history-meta';
        var bits = [];
        if (meta.goal) bits.push('Goal: ' + String(meta.goal).replace(/_/g, ' '));
        if (meta.location) bits.push('Location: ' + String(meta.location));
        if (meta.experience) bits.push('Level: ' + String(meta.experience));
        bits.push(routine.days.length + (routine.days.length === 1 ? ' day' : ' days'));
        bits.push(totalEx + (totalEx === 1 ? ' exercise' : ' exercises'));
        bits.push(totalSets + (totalSets === 1 ? ' set' : ' sets'));
        bits.push('About ' + estMinutes + ' min');
        bits.push('Difficulty: ' + difficulty);
        bits.forEach(function (b, idx) {
            var s = document.createElement('span');
            s.textContent = b;
            metaLine.appendChild(s);
            if (idx < bits.length - 1) {
                var sep = document.createElement('span');
                sep.setAttribute('aria-hidden', 'true');
                sep.textContent = '·';
                metaLine.appendChild(sep);
            }
        });
        card.appendChild(metaLine);

        el('stat-sets').textContent = String(totalSets);
        var noteCount = countNotes();
        el('stat-routine-note').textContent = totalEx + (totalEx === 1 ? ' exercise' : ' exercises') + ' across ' + routine.days.length + (routine.days.length === 1 ? ' day' : ' days') + (noteCount > 0 ? ' · ' + noteCount + (noteCount === 1 ? ' exercise note' : ' exercise notes') + ' saved.' : '.');
    }

    function renderHistory(history) {
        var list = el('history-list');
        list.innerHTML = '';
        if (history.length === 0) {
            var p = document.createElement('p');
            p.textContent = 'No plans recorded yet. Generate a plan in the Workout Planner and it will show up here.';
            list.appendChild(p);
            el('history-note').textContent = '';
            return;
        }
        history.forEach(function (h) {
            var item = document.createElement('div');
            item.className = 'history-item';
            var title = document.createElement('h3');
            title.textContent = h.title;
            item.appendChild(title);
            var metaLine = document.createElement('div');
            metaLine.className = 'history-meta';
            if (h.goal) {
                var goal = document.createElement('span');
                goal.className = 'history-goal';
                goal.textContent = String(h.goal).replace(/_/g, ' ');
                metaLine.appendChild(goal);
            }
            if (h.date) {
                var date = document.createElement('span');
                date.textContent = h.date;
                metaLine.appendChild(date);
            }
            item.appendChild(metaLine);
            list.appendChild(item);
        });
        el('history-note').textContent = history.length >= 5
            ? 'Showing your last 5 plans — older plans are not kept by the planner.'
            : 'Showing all ' + history.length + (history.length === 1 ? ' plan' : ' plans') + ' stored in this browser.';
    }

    function render() {
        var xp = readXP();
        var history = readHistory();
        var routine = readRoutine();
        var hasData = xp > 0 || history.length > 0 || routine !== null;

        el('empty-state').hidden = hasData;
        el('dashboard').hidden = !hasData;
        if (!hasData) return;

        var level = Math.floor(xp / 100) + 1;
        var xpIntoLevel = xp % 100;
        var xpToNext = 100 - xpIntoLevel;
        el('stat-level').textContent = String(level);
        el('stat-xp').textContent = xp + ' XP total';
        el('stat-xp-next').textContent = xpToNext + ' XP to Level ' + (level + 1);
        var bar = el('xp-bar');
        var fill = el('xp-bar-fill');
        fill.style.width = xpIntoLevel + '%';
        bar.setAttribute('aria-valuenow', String(xpIntoLevel));
        bar.setAttribute('aria-valuetext', xpIntoLevel + ' of 100 XP towards Level ' + (level + 1));

        el('stat-plans').textContent = String(history.length);

        var streakInfo = computeStreak(history);
        if (streakInfo.streak === null) {
            el('stat-streak').textContent = '–';
            el('stat-streak-note').textContent = 'No usable plan dates stored, so a streak cannot be calculated.';
        } else {
            el('stat-streak').textContent = String(streakInfo.streak) + (streakInfo.streak === 1 ? ' day' : ' days');
            el('stat-streak-note').textContent = streakInfo.streak === 0
                ? 'No plan generated today or yesterday.'
                : 'Consecutive days with a generated plan, from your last ' + streakInfo.parseable + ' dated ' + (streakInfo.parseable === 1 ? 'plan' : 'plans') + '.';
        }

        renderRoutine(routine);
        renderHistory(history);
    }

    function clearData() {
        if (!window.confirm('Delete all progress saved by the Workout Planner in this browser (XP, recent plans, saved routine and exercise notes)? This cannot be undone.')) return;
        try {
            var toRemove = [];
            for (var i = 0; i < window.localStorage.length; i++) {
                var key = window.localStorage.key(i);
                if (key && (key === 'gt_user_xp' || key === 'gt_workout_history' || key === 'gt_custom_routine' || /^gt_note_\d+_\d+$/.test(key))) toRemove.push(key);
            }
            toRemove.forEach(function (k) { window.localStorage.removeItem(k); });
        } catch (e) { /* private mode: nothing stored */ }
        window.location.reload();
    }

    el('clear-data-btn').addEventListener('click', clearData);
    render();
})();
