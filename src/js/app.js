(function () {
  var KM_PER_MILE = 1.609344;
  var PRESETS = {
    "5k": { name: "5K", km: 5 },
    "10k": { name: "10K", km: 10 },
    "half": { name: "Half", km: 21.0975 },
    "marathon": { name: "Marathon", km: 42.195 },
    "mile": { km: KM_PER_MILE },
    "custom": null
  };

  function $(id) { return document.getElementById(id); }
  function num(id, fallback) {
    var el = $(id);
    if (!el) return fallback;
    var v = parseFloat(String(el.value).replace(/,/g, ""));
    return isFinite(v) ? v : fallback;
  }
  function setText(id, text) {
    var el = $(id);
    if (el) el.textContent = text;
  }
  function pad2(n) { return String(Math.floor(n)).padStart(2, "0"); }

  function parseHMS(h, m, s) {
    h = Math.max(0, h || 0);
    m = Math.max(0, m || 0);
    s = Math.max(0, s || 0);
    return h * 3600 + m * 60 + s;
  }

  function formatHMS(totalSeconds) {
    if (!isFinite(totalSeconds) || totalSeconds < 0) return "—";
    totalSeconds = Math.round(totalSeconds);
    var h = Math.floor(totalSeconds / 3600);
    var m = Math.floor((totalSeconds % 3600) / 60);
    var s = totalSeconds % 60;
    if (h > 0) return h + ":" + pad2(m) + ":" + pad2(s);
    return m + ":" + pad2(s);
  }

  function formatPace(secondsPerUnit) {
    if (!isFinite(secondsPerUnit) || secondsPerUnit <= 0) return "—";
    return formatHMS(secondsPerUnit);
  }

  function unitLabel() {
    var u = document.body.getAttribute("data-unit") || "miles";
    return u === "km" ? "km" : "mi";
  }

  function getUnit() {
    return document.body.getAttribute("data-unit") || "miles";
  }

  // Keep full precision across unit switches. Edits and presets replace the stored values.
  // Distances are km, target speed is km/h, and paces are seconds per km.
  var metricValues = {};
  var pacePerKm = {};
  function kmPerUnit() {
    return getUnit() === "km" ? 1 : KM_PER_MILE;
  }

  function bindMeasurements() {
    ["distance", "bike-distance", "bike-speed", "tm-distance", "rw-distance"].forEach(function (id) {
      var input = $(id);
      if (!input) return;
      function read() {
        metricValues[id] = input.valueAsNumber * kmPerUnit();
      }
      read();
      input.addEventListener("input", read);
    });
    ["pace", "tm-pace", "rw-run-pace", "rw-walk-pace"].forEach(function (id) {
      var min = $(id + "-min"), sec = $(id + "-sec");
      if (!min || !sec) return;
      function read() {
        pacePerKm[id] = parseHMS(0, min.valueAsNumber, sec.valueAsNumber) / kmPerUnit();
      }
      read();
      min.addEventListener("input", read);
      sec.addEventListener("input", read);
    });
  }

  function showMeasurement(id) {
    var value = metricValues[id] / kmPerUnit();
    var digits = id === "bike-speed" ? 2 : id === "distance" ? 4 : 3;
    $(id).value = isFinite(value) ? String(Number(value.toFixed(digits))) : "";
  }

  function setDistanceKm(km) {
    metricValues.distance = km;
    showMeasurement("distance");
  }

  function setUnit(u) {
    if (u === getUnit()) return;
    document.body.setAttribute("data-unit", u);
    document.querySelectorAll("[data-unit-btn]").forEach(function (btn) {
      btn.setAttribute("aria-pressed", btn.getAttribute("data-unit-btn") === u ? "true" : "false");
    });
    document.querySelectorAll("[data-unit-label]").forEach(function (el) {
      el.textContent = u === "km" ? "km" : "mi";
    });
    Object.keys(metricValues).forEach(showMeasurement);
    Object.keys(pacePerKm).forEach(function (id) {
      var seconds = Math.round(pacePerKm[id] * kmPerUnit());
      if (seconds > 0) {
        $(id + "-min").value = Math.floor(seconds / 60);
        $(id + "-sec").value = seconds % 60;
      }
    });
    calc();
  }

  function getMode() {
    return document.body.getAttribute("data-calc-mode") || "pace";
  }

  function setMode(mode) {
    document.body.setAttribute("data-calc-mode", mode);
    document.querySelectorAll("[data-mode-btn]").forEach(function (btn) {
      btn.setAttribute("aria-pressed", btn.getAttribute("data-mode-btn") === mode ? "true" : "false");
    });
    var showDistance = mode !== "distance";
    var showTime = mode !== "time";
    var showPace = mode !== "pace";
    var distBlock = $("block-distance");
    var timeBlock = $("block-time");
    var paceBlock = $("block-pace");
    if (distBlock) distBlock.classList.toggle("hidden", !showDistance && mode === "distance");
    // Always show two of three inputs based on mode:
    // pace mode: distance + time -> pace
    // finish mode: distance + pace -> time
    // distance mode: time + pace -> distance
    if (distBlock) distBlock.classList.toggle("hidden", mode === "distance");
    if (timeBlock) timeBlock.classList.toggle("hidden", mode === "finish");
    if (paceBlock) paceBlock.classList.toggle("hidden", mode === "pace");
    calc();
  }

  function applyPreset(key) {
    var p = PRESETS[key];
    var dist = $("distance");
    if (!dist) return;
    if (!p) {
      dist.focus();
      return;
    }
    setDistanceKm(p.km);
    calc();
  }

  function calc() {
    if (!$("out-pace") && !$("out-primary")) return;
    var mode = getMode();
    var unit = getUnit();
    var distance = metricValues.distance || 0;
    var timeSec = parseHMS(num("hours", 0), num("minutes", 0), num("seconds", 0));
    var paceSec = pacePerKm.pace;

    var pace, finish, distOut, note;

    if (mode === "pace") {
      if (distance <= 0 || timeSec <= 0) {
        renderEmpty("Enter distance and finish time.");
        return;
      }
      pace = timeSec / distance;
      finish = timeSec;
      distOut = distance;
      note = "Pace from distance ÷ time.";
    } else if (mode === "finish") {
      if (distance <= 0 || paceSec <= 0) {
        renderEmpty("Enter distance and target pace.");
        return;
      }
      pace = paceSec;
      finish = paceSec * distance;
      distOut = distance;
      note = "Finish time from pace × distance.";
    } else {
      if (timeSec <= 0 || paceSec <= 0) {
        renderEmpty("Enter time and pace.");
        return;
      }
      pace = paceSec;
      finish = timeSec;
      distOut = timeSec / paceSec;
      note = "Distance from time ÷ pace.";
      setDistanceKm(distOut);
    }

    // Convert only the outputs. In particular, never multiply a rounded pace
    // by the display distance to calculate finish time.
    var displayPace = pace * kmPerUnit();
    distOut /= kmPerUnit();
    var label = unit === "km" ? "/km" : "/mi";
    var speed = displayPace > 0 ? 3600 / displayPace : 0;
    var speedLabel = unit === "km" ? "km/h" : "mph";

    setText("out-pace", formatPace(displayPace) + " " + label);
    setText("out-finish", formatHMS(finish));
    setText("out-distance", (isFinite(distOut) ? distOut.toFixed(3) : "—") + " " + (unit === "km" ? "km" : "mi"));
    setText("out-speed", speed > 0 ? speed.toFixed(2) + " " + speedLabel : "—");
    setText("out-primary", formatPace(displayPace) + " " + label);
    setText("out-note", note);

    // splits table for common races if we have a pace
    renderSplits(pace, unit);
    renderEquivalent(displayPace, unit);
  }

  function renderEmpty(msg) {
    setText("out-pace", "—");
    setText("out-finish", "—");
    setText("out-distance", "—");
    setText("out-speed", "—");
    setText("out-primary", "—");
    setText("out-equiv", "—");
    setText("out-note", msg || "");
    var splits = $("splits-body");
    if (splits) splits.innerHTML = "";
  }

  function renderSplits(secondsPerKm, unit) {
    var body = $("splits-body");
    if (!body || !isFinite(secondsPerKm) || secondsPerKm <= 0) return;
    var rows = [];
    var factor = kmPerUnit();
    for (var i = 1; i <= 5; i++) {
      rows.push({ label: i + " " + unitLabel(), sec: secondsPerKm * factor * i });
    }
    ["5k", "10k", "half", "marathon"].forEach(function (key) {
      var race = PRESETS[key];
      var d = race.km / factor;
      rows.push({ label: race.name + " (" + d.toFixed(unit === "km" ? 1 : 2) + ")", sec: secondsPerKm * race.km });
    });
    body.innerHTML = rows.map(function (r) {
      return "<tr><td>" + r.label + "</td><td>" + formatHMS(r.sec) + "</td></tr>";
    }).join("");
  }

  function renderEquivalent(pacePerUnit, unit) {
    var el = $("out-equiv");
    if (!el || !isFinite(pacePerUnit) || pacePerUnit <= 0) return;
    // convert pace to the other unit
    if (unit === "miles") {
      var perKm = pacePerUnit / KM_PER_MILE;
      el.textContent = formatPace(perKm) + " /km";
    } else {
      var perMi = pacePerUnit * KM_PER_MILE;
      el.textContent = formatPace(perMi) + " /mi";
    }
  }

  // Treadmill: incline-adjusted effort (simple rule of thumb: +1% incline ≈ +15–20 sec/mi effort)
  function calcTreadmill() {
    if (!$("tm-out-pace")) return;
    var unit = getUnit();
    var paceSec = pacePerKm["tm-pace"] * kmPerUnit();
    var incline = Math.max(0, num("tm-incline", 0));
    var distance = metricValues["tm-distance"] || 0;
    if (paceSec <= 0) {
      setText("tm-out-pace", "—");
      setText("tm-out-effort", "—");
      setText("tm-out-finish", "—");
      setText("tm-out-note", "Enter treadmill pace.");
      return;
    }
    // Rough outdoor-equivalent: each 1% incline adds ~12 sec/km or ~20 sec/mi of effort
    var addPer = unit === "km" ? 12 : 20;
    var effortPace = paceSec + incline * addPer;
    var finish = distance > 0 ? pacePerKm["tm-pace"] * distance : 0;
    setText("tm-out-pace", formatPace(paceSec) + (unit === "km" ? " /km" : " /mi"));
    setText("tm-out-effort", formatPace(effortPace) + (unit === "km" ? " /km equiv." : " /mi equiv."));
    setText("tm-out-finish", distance > 0 ? formatHMS(finish) : "—");
    setText("tm-out-note", "Rule of thumb only: ~" + addPer + "s per " + (unit === "km" ? "km" : "mi") + " added per 1% incline for outdoor-equivalent effort.");
  }

  // Bike pace: distance + time -> speed (mph/kph) and pace
  function calcBike() {
    if (!$("bike-out-speed")) return;
    var unit = getUnit();
    var distance = metricValues["bike-distance"] || 0;
    var timeSec = parseHMS(num("bike-hours", 0), num("bike-minutes", 0), num("bike-seconds", 0));
    var speedIn = metricValues["bike-speed"] || 0;
    var mode = document.body.getAttribute("data-bike-mode") || "speed";
    if (mode === "speed") {
      if (distance <= 0 || timeSec <= 0) {
        setText("bike-out-speed", "—");
        setText("bike-out-pace", "—");
        setText("bike-out-finish", "—");
        setText("bike-out-note", "Enter distance and ride time.");
        return;
      }
      var speed = distance / (timeSec / 3600) / kmPerUnit();
      var pace = timeSec / distance * kmPerUnit();
      setText("bike-out-speed", speed.toFixed(2) + (unit === "km" ? " km/h" : " mph"));
      setText("bike-out-pace", formatPace(pace) + (unit === "km" ? " /km" : " /mi"));
      setText("bike-out-finish", formatHMS(timeSec));
      setText("bike-out-note", "Average speed from distance ÷ time.");
    } else {
      if (distance <= 0 || speedIn <= 0) {
        setText("bike-out-speed", "—");
        setText("bike-out-pace", "—");
        setText("bike-out-finish", "—");
        setText("bike-out-note", "Enter distance and target speed.");
        return;
      }
      var finish = (distance / speedIn) * 3600;
      var pace2 = finish / distance * kmPerUnit();
      setText("bike-out-speed", (speedIn / kmPerUnit()).toFixed(2) + (unit === "km" ? " km/h" : " mph"));
      setText("bike-out-pace", formatPace(pace2) + (unit === "km" ? " /km" : " /mi"));
      setText("bike-out-finish", formatHMS(finish));
      setText("bike-out-note", "Finish time from distance ÷ speed.");
    }
  }

  // Run-walk: run min + walk min intervals over distance
  function calcRunWalk() {
    if (!$("rw-out-pace")) return;
    var unit = getUnit();
    var distance = metricValues["rw-distance"] || 0;
    var runMin = Math.max(0, num("rw-run-min", 0));
    var walkMin = Math.max(0, num("rw-walk-min", 0));
    var runPace = pacePerKm["rw-run-pace"];
    var walkPace = pacePerKm["rw-walk-pace"];
    if (distance <= 0 || (runMin + walkMin) <= 0 || runPace <= 0 || walkPace <= 0) {
      setText("rw-out-pace", "—");
      setText("rw-out-finish", "—");
      setText("rw-out-note", "Enter distance, run/walk intervals, and paces.");
      return;
    }
    var cycle = runMin + walkMin;
    var runFrac = runMin / cycle;
    var walkFrac = walkMin / cycle;
    // Intervals are time-weighted: distance covered = runTime/runPace + walkTime/walkPace.
    var avgPace = cycle / (runMin / runPace + walkMin / walkPace);
    var finish = avgPace * distance;
    setText("rw-out-pace", formatPace(avgPace * kmPerUnit()) + (unit === "km" ? " /km" : " /mi"));
    setText("rw-out-finish", formatHMS(finish));
    setText("rw-out-run-share", Math.round(runFrac * 100) + "% run / " + Math.round(walkFrac * 100) + "% walk");
    setText("rw-out-note", "Average pace uses total interval time divided by distance covered.");
  }


  function checkpoints(distance, step, label, seconds) {
    var rows = [];
    for (var i = 1; i * step < distance - 1e-8; i++) {
      rows.push([i * step + " " + label, formatHMS(seconds * i * step / distance)]);
    }
    rows.push(["Finish (" + Number(distance.toFixed(6)) + " " + label + ")", formatHMS(seconds)]);
    return rows;
  }

  function downloadCsv(csv, name) {
    var objectUrl = URL.createObjectURL(new Blob([csv], {type: "text/csv;charset=utf-8"}));
    var link = document.createElement("a");
    link.href = objectUrl;
    link.download = name;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(function () { URL.revokeObjectURL(objectUrl); }, 1000);
  }

  function csvText(rows) {
    return rows.map(function (row) { return row.join(","); }).join("\r\n") + "\r\n";
  }

  function bindChart() {
    if (!$("pace-chart")) return;
    var goals = Array.from({length: 11}, function (_, i) { return 10800 + i * 900; });
    var header = ["Checkpoint"].concat(goals.map(formatHMS));
    ["miles", "km"].forEach(function (unit) {
      var metric = unit === "km";
      var km = PRESETS.marathon.km;
      var columns = goals.map(function (goal) {
        return checkpoints(metric ? km : km / KM_PER_MILE, metric ? 5 : 1, metric ? "km" : "mi", goal);
      });
      var rows = [["Start"].concat(goals.map(function () { return formatHMS(0); }))];
      columns[0].forEach(function (row, i) {
        rows.push([row[0]].concat(columns.map(function (column) { return column[i][1]; })));
      });
      header.forEach(function (label) {
        var th = document.createElement("th");
        th.scope = "col";
        th.textContent = label;
        $("chart-head-" + unit).appendChild(th);
      });
      rows.forEach(function (row) {
        var tr = $("chart-body-" + unit).insertRow();
        row.forEach(function (value, i) {
          if (i) tr.insertCell().textContent = value;
          else {
            var th = document.createElement("th");
            th.scope = "row";
            th.textContent = value;
            tr.appendChild(th);
          }
        });
      });
      $("chart-csv-" + unit).addEventListener("click", function () {
        downloadCsv(csvText([header].concat(rows)), "marathon-pace-chart-" + unit + ".csv");
      });
    });
    function showChart() {
      $("chart-miles").hidden = getUnit() !== "miles";
      $("chart-km").hidden = getUnit() !== "km";
    }
    $("pace-chart").querySelectorAll("[data-unit-btn]").forEach(function (button) {
      button.addEventListener("click", showChart);
    });
    showChart();
  }

  function bindMarathon() {
    var form = $("marathon-form");
    if (!form) return;
    var select = $("marathon-distance");
    var custom = $("marathon-custom");
    var copy = $("marathon-copy");
    var download = $("marathon-csv");
    var timeIds = ["marathon-hours", "marathon-minutes", "marathon-seconds"];
    var customKm = PRESETS.marathon.km;
    var csv = "";
    var summary = "";


    function renderRows(id, rows) {
      var body = $(id);
      body.replaceChildren();
      rows.forEach(function (row) {
        var tr = body.insertRow();
        row.forEach(function (value) { tr.insertCell().textContent = value; });
      });
    }

    function update() {
      var metric = getUnit() === "km";
      var isCustom = select.value === "custom";
      $("marathon-custom-field").hidden = !isCustom;
      custom.disabled = !isCustom;
      var extraDistances = { "10mi": 10 * KM_PER_MILE, "50k": 50 };
      var km = isCustom ? customKm : (PRESETS[select.value]?.km || extraDistances[select.value]);
      var seconds = parseHMS.apply(null, timeIds.map(function (id) { return num(id, 0); }));
      var valid = form.checkValidity() && seconds > 0 && km > 0 && km <= 1000;
      var pace = "—", speed = "—", finish = "—";
      var kmRows = [], mileRows = [];
      if (valid) {
        var distance = metric ? km : km / KM_PER_MILE;
        pace = formatPace(seconds / distance) + " /" + unitLabel();
        speed = (distance * 3600 / seconds).toFixed(2) + (metric ? " km/h" : " mph");
        finish = formatHMS(seconds);
        kmRows = checkpoints(km, 5, "km", seconds);
        mileRows = checkpoints(km / KM_PER_MILE, 1, "mi", seconds);
        csv = csvText([["checkpoint_set","checkpoint","elapsed_time"]].concat(
          kmRows.map(function (row) { return ["5 km"].concat(row); }),
          mileRows.map(function (row) { return ["1 mile"].concat(row); })
        ));
        summary = "Average pace: " + pace + "\nAverage speed: " + speed + "\nFinish time: " + finish;
      }
      setText("marathon-pace", pace);
      setText("marathon-speed", speed);
      setText("marathon-finish", finish);
      renderRows("marathon-km-splits", kmRows);
      renderRows("marathon-mile-splits", mileRows);
      copy.disabled = download.disabled = !valid;
      setText("marathon-status", valid ? "" : "Enter a positive finish time and a distance up to 1,000 km (621.371 mi).");
    }

    custom.addEventListener("input", function () {
      customKm = custom.valueAsNumber * (getUnit() === "km" ? 1 : KM_PER_MILE);
    });
    form.addEventListener("input", update);
    form.addEventListener("submit", function (event) { event.preventDefault(); update(); });
    document.querySelectorAll("[data-unit-btn]").forEach(function (button) {
      button.addEventListener("click", function () {
        var distance = getUnit() === "km" ? customKm : customKm / KM_PER_MILE;
        custom.value = Number.isFinite(distance) ? String(Number(distance.toFixed(9))) : "";
        update();
      });
    });
    copy.addEventListener("click", async function () {
      try {
        await navigator.clipboard.writeText(summary);
        setText("marathon-status", "Result copied.");
      } catch {
        setText("marathon-status", "Clipboard unavailable. Select the result to copy it manually.");
      }
    });
    download.addEventListener("click", function () { downloadCsv(csv, "marathon-splits.csv"); });
    update();
  }

  function bind() {
    bindMeasurements();
    document.querySelectorAll("[data-unit-btn]").forEach(function (btn) {
      btn.addEventListener("click", function () { setUnit(btn.getAttribute("data-unit-btn")); calcTreadmill(); calcBike(); calcRunWalk(); });
    });
    document.querySelectorAll("[data-mode-btn]").forEach(function (btn) {
      btn.addEventListener("click", function () { setMode(btn.getAttribute("data-mode-btn")); });
    });
    document.querySelectorAll("[data-preset]").forEach(function (btn) {
      btn.addEventListener("click", function () { applyPreset(btn.getAttribute("data-preset")); });
    });
    document.querySelectorAll("[data-bike-mode-btn]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var m = btn.getAttribute("data-bike-mode-btn");
        document.body.setAttribute("data-bike-mode", m);
        document.querySelectorAll("[data-bike-mode-btn]").forEach(function (b) {
          b.setAttribute("aria-pressed", b.getAttribute("data-bike-mode-btn") === m ? "true" : "false");
        });
        var speedBlock = $("bike-block-speed");
        var timeBlock = $("bike-block-time");
        if (speedBlock) speedBlock.classList.toggle("hidden", m === "speed");
        if (timeBlock) timeBlock.classList.toggle("hidden", m !== "speed");
        calcBike();
      });
    });
    ["distance","hours","minutes","seconds","pace-min","pace-sec"].forEach(function (id) {
      var el = $(id);
      if (el) el.addEventListener("input", calc);
    });
    ["tm-pace-min","tm-pace-sec","tm-incline","tm-distance"].forEach(function (id) {
      var el = $(id);
      if (el) el.addEventListener("input", calcTreadmill);
    });
    ["bike-distance","bike-hours","bike-minutes","bike-seconds","bike-speed"].forEach(function (id) {
      var el = $(id);
      if (el) el.addEventListener("input", calcBike);
    });
    ["rw-distance","rw-run-min","rw-walk-min","rw-run-pace-min","rw-run-pace-sec","rw-walk-pace-min","rw-walk-pace-sec"].forEach(function (id) {
      var el = $(id);
      if (el) el.addEventListener("input", calcRunWalk);
    });
    var calcBtn = $("calc-btn");
    if (calcBtn) calcBtn.addEventListener("click", function () { calc(); calcTreadmill(); calcBike(); calcRunWalk(); });
    var resetBtn = $("reset-btn");
    if (resetBtn) resetBtn.addEventListener("click", function () {
      if ($("distance")) setDistanceKm(PRESETS["5k"].km);
      var h = $("hours"); if (h) h.value = "0";
      var m = $("minutes"); if (m) m.value = "28";
      var s = $("seconds"); if (s) s.value = "0";
      setMode("pace");
      calc();
    });

    bindMarathon();
    bindChart();

    // init
    if (document.body.getAttribute("data-page") === "home") {
      setMode(getMode());
      calc();
    }
    if (document.body.getAttribute("data-page") === "treadmill") calcTreadmill();
    if (document.body.getAttribute("data-page") === "bike") calcBike();
    if (document.body.getAttribute("data-page") === "runwalk") calcRunWalk();
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", bind);
  else bind();
})();
