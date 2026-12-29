let currentComparison = null;
const API_BASE = "http://127.0.0.1:8000";
const CATEGORIES = [
  "Performance",
  "Gaming",
  "Coding & Dev",
  "Display",
  "Battery & Power",
  "Portability",
  "Ports & Compatibility",
];
const NO_DGPU_LABEL = "No Dedicated GPU (Integrated)";

let allLaptops = [];
let uniqueNames = [];
const selectedId = { 1: null, 2: null };

const getStorage = (l) =>
  (l.other_specifications && l.other_specifications.storage)
    ? String(l.other_specifications.storage)
    : "Not Specified";
const getRamLabel = (l) => `${l.ram_gb}GB ${l.ram_type}`;
const getGpuLabel = (l) =>
  (l && l.gpu_name && String(l.gpu_name).trim())
    ? String(l.gpu_name).trim()
    : NO_DGPU_LABEL;

function getSelectedUsage() {
  const usageEl = document.getElementById("primary-usage");
  return usageEl ? usageEl.value : "balanced";
}

function formatGpuSpec(l, r) {
  if (!l || !l.gpu_name || !String(l.gpu_name).trim()) {
    return NO_DGPU_LABEL;
  }

  const gpuName = String(l.gpu_name).trim();
  let vramText = "";
  if (l.vram_gb != null && l.vram_gb !== "") {
    const vramVal = Number(l.vram_gb);
    if (Number.isFinite(vramVal) && vramVal > 0) {
      vramText = ` ${vramVal}GB`;
    }
  }

  const effPct = r ? r.gpu_efficiency_pct : null;
  if (
    l.laptop_gpu_tgp_w == null || l.laptop_gpu_tgp_w === "" ||
    l.max_real_tgp_w == null || l.max_real_tgp_w === "" ||
    effPct == null
  ) {
    return `${gpuName}${vramText}`;
  }

  const laptopTgp = Number(l.laptop_gpu_tgp_w);
  const maxTgp = Number(l.max_real_tgp_w);
  if (!Number.isFinite(laptopTgp) || !Number.isFinite(maxTgp) || maxTgp <= 0 || laptopTgp < 0) {
    return `${gpuName}${vramText}`;
  }

  return `${gpuName}${vramText} (${laptopTgp}W / ${maxTgp}W = ${effPct}%)`;
}

// Build empty category bars on load
function initCategoryBars() {
  const container = document.getElementById("categoryBars");
  container.innerHTML = CATEGORIES.map((cat, idx) => `
    <div class="cat-row">
      <div><strong>${cat}</strong></div>
      <div id="v1_${idx}" class="val-txt l1-color">--</div>
      <div class="bar-bg"><div id="b1_${idx}" class="bar-fill"></div></div>
      <div class="bar-bg"><div id="b2_${idx}" class="bar-fill"></div></div>
      <div id="v2_${idx}" class="val-txt l2-color">--</div>
    </div>
  `).join("");
}

// Fetch all laptops from FastAPI on startup
async function loadLaptops() {
  const statusEl = document.getElementById("apiStatus");
  try {
    const res = await fetch(`${API_BASE}/laptops`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    allLaptops = data.laptops || [];
    uniqueNames = [...new Set(allLaptops.map(l => l.laptop_name))].sort();

    statusEl.textContent = `Connected to PostgreSQL via FastAPI • ${allLaptops.length} laptops loaded`;
    statusEl.className = "status-pill ok";
  } catch (err) {
    statusEl.textContent = "Cannot reach FastAPI at http://127.0.0.1:8000 — start uvicorn first";
    statusEl.className = "status-pill err";
  }
}

function populateSelect(selectEl, values, placeholder) {
  selectEl.innerHTML = "";
  const defaultOpt = document.createElement("option");
  defaultOpt.value = "";
  defaultOpt.textContent = placeholder;
  selectEl.appendChild(defaultOpt);

  values.forEach(v => {
    const opt = document.createElement("option");
    opt.value = v;
    opt.textContent = v;
    selectEl.appendChild(opt);
  });
  selectEl.disabled = values.length === 0;
}

function clearFrom(side, level) {
  const levels = ["cpu", "gpu", "ram", "sto"];
  const labels = { cpu: "Select CPU", gpu: "Select GPU", ram: "Select RAM", sto: "Select Storage" };
  for (let i = levels.indexOf(level); i < levels.length; i++) {
    populateSelect(document.getElementById(`${levels[i]}${side}`), [], labels[levels[i]]);
  }
  selectedId[side] = null;
}

// Setup manual search + cascading filters for side 1 and side 2
function setupSelector(side) {
  const nameInput = document.getElementById(`name${side}`);
  const sugBox = document.getElementById(`sug${side}`);
  const cpuEl = document.getElementById(`cpu${side}`);
  const gpuEl = document.getElementById(`gpu${side}`);
  const ramEl = document.getElementById(`ram${side}`);
  const stoEl = document.getElementById(`sto${side}`);

  function chooseName(chosenName) {
    nameInput.value = chosenName;
    sugBox.style.display = "none";
    clearFrom(side, "cpu");
    const cpus = [...new Set(allLaptops.filter(l => l.laptop_name === chosenName).map(l => l.cpu_name))].sort();
    populateSelect(cpuEl, cpus, "Select CPU");
  }

  nameInput.addEventListener("input", () => {
    const typed = nameInput.value.trim().toLowerCase();
    clearFrom(side, "cpu");
    if (!typed) { sugBox.style.display = "none"; return; }

    const matches = uniqueNames.filter(n => n.toLowerCase().includes(typed)).slice(0, 8);
    if (matches.length > 0) {
      sugBox.innerHTML = matches.map(m => `<div>${m}</div>`).join("");
      sugBox.style.display = "block";
      Array.from(sugBox.children).forEach(div => {
        div.addEventListener("mousedown", () => chooseName(div.textContent));
      });
    } else {
      sugBox.style.display = "none";
    }

    const exact = uniqueNames.find(n => n.toLowerCase() === typed);
    if (exact) chooseName(exact);
  });

  nameInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && sugBox.style.display === "block" && sugBox.firstChild) {
      e.preventDefault();
      chooseName(sugBox.firstChild.textContent);
    } else if (e.key === "Escape") {
      sugBox.style.display = "none";
    }
  });

  nameInput.addEventListener("blur", () => setTimeout(() => { sugBox.style.display = "none"; }, 150));

  cpuEl.addEventListener("change", () => {
    clearFrom(side, "gpu");
    const name = nameInput.value.trim(), cpu = cpuEl.value;
    if (!cpu) return;
    const gpus = [...new Set(allLaptops.filter(l => l.laptop_name === name && l.cpu_name === cpu).map(getGpuLabel))].sort();
    populateSelect(gpuEl, gpus, "Select GPU");
  });

  gpuEl.addEventListener("change", () => {
    clearFrom(side, "ram");
    const name = nameInput.value.trim(), cpu = cpuEl.value, gpu = gpuEl.value;
    if (!gpu) return;
    const rams = [...new Set(allLaptops.filter(l => l.laptop_name === name && l.cpu_name === cpu && getGpuLabel(l) === gpu).map(getRamLabel))].sort();
    populateSelect(ramEl, rams, "Select RAM");
  });

  ramEl.addEventListener("change", () => {
    clearFrom(side, "sto");
    const name = nameInput.value.trim(), cpu = cpuEl.value, gpu = gpuEl.value, ram = ramEl.value;
    if (!ram) return;
    const stos = [...new Set(allLaptops.filter(l =>
      l.laptop_name === name && l.cpu_name === cpu && getGpuLabel(l) === gpu && getRamLabel(l) === ram
    ).map(getStorage))].sort();
    populateSelect(stoEl, stos, "Select Storage");
  });

  stoEl.addEventListener("change", () => {
    const name = nameInput.value.trim(), cpu = cpuEl.value, gpu = gpuEl.value, ram = ramEl.value, sto = stoEl.value;
    const found = allLaptops.find(l =>
      l.laptop_name === name && l.cpu_name === cpu && getGpuLabel(l) === gpu && getRamLabel(l) === ram && getStorage(l) === sto
    );
    selectedId[side] = found ? found.id : null;
  });
}

// Update overall score cards + winner box for the chosen Primary Usage profile
function updateMainScoreBar(usageKey) {
  if (!currentComparison) return;

  const r1 = currentComparison.laptop1.ratings;
  const r2 = currentComparison.laptop2.ratings;

  const s1 = (r1.usage_scores && r1.usage_scores[usageKey] != null)
    ? r1.usage_scores[usageKey]
    : r1.overall;
  const s2 = (r2.usage_scores && r2.usage_scores[usageKey] != null)
    ? r2.usage_scores[usageKey]
    : r2.overall;
  const margin = Math.abs(s1 - s2).toFixed(1);

  document.getElementById("l1Score").textContent = `${s1} / 100`;
  document.getElementById("l2Score").textContent = `${s2} / 100`;

  const winnerBox = document.getElementById("winnerBox");
  if (s1 > s2) {
    winnerBox.innerHTML = `<span class="win-color">🏆 Laptop 1 Wins<br>(+${margin} pts)</span>`;
  } else if (s2 > s1) {
    winnerBox.innerHTML = `<span class="win-color">🏆 Laptop 2 Wins<br>(+${margin} pts)</span>`;
  } else {
    winnerBox.innerHTML = `<span class="tie-color">🤝 Exact Tie</span>`;
  }
}

function setupUsageSelector() {
  const usageEl = document.getElementById("primary-usage");
  if (usageEl) {
    usageEl.addEventListener("change", (e) => {
      updateMainScoreBar(e.target.value);
    });
  }
}

// Call FastAPI /compare so Python rating_engine.py computes all 0-100 scores
async function compareLaptops() {
  if (!selectedId[1] || !selectedId[2]) {
    alert("Please select Name, CPU, GPU, RAM, and Storage for both laptops first.");
    return;
  }

  try {
    const res = await fetch(`${API_BASE}/compare?id1=${selectedId[1]}&id2=${selectedId[2]}`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();

    currentComparison = data;

    const l1 = data.laptop1.specs, r1 = data.laptop1.ratings;
    const l2 = data.laptop2.specs, r2 = data.laptop2.ratings;

    document.getElementById("l1Title").textContent = l1.laptop_name;
    document.getElementById("l2Title").textContent = l2.laptop_name;

    // Render main score banner for the selected usage profile
    updateMainScoreBar(getSelectedUsage());

    // Update Category Bars
    CATEGORIES.forEach((cat, idx) => {
      const s1 = r1.categories[cat] ?? 0;
      const s2 = r2.categories[cat] ?? 0;

      const v1 = document.getElementById(`v1_${idx}`);
      const v2 = document.getElementById(`v2_${idx}`);
      const b1 = document.getElementById(`b1_${idx}`);
      const b2 = document.getElementById(`b2_${idx}`);

      v1.textContent = s1;
      v2.textContent = s2;
      v1.className = `val-txt ${s1 > s2 ? "win-color" : "l1-color"}`;
      v2.className = `val-txt ${s2 > s1 ? "win-color" : "l2-color"}`;

      b1.style.width = `${s1}%`;
      b2.style.width = `${s2}%`;
      b1.className = `bar-fill ${s1 > s2 ? "win" : ""}`;
      b2.className = `bar-fill ${s2 > s1 ? "win" : ""}`;
    });

    // Update Spec Table
    document.getElementById("th1").textContent = l1.laptop_name;
    document.getElementById("th2").textContent = l2.laptop_name;
    const o1 = l1.other_specifications || {}, o2 = l2.other_specifications || {};
    const price1 = (l1.price_inr != null && l1.price_inr !== "") ? `₹${Number(l1.price_inr).toLocaleString("en-IN")}` : "-";
    const price2 = (l2.price_inr != null && l2.price_inr !== "") ? `₹${Number(l2.price_inr).toLocaleString("en-IN")}` : "-";

    const rows = [
      ["Model No.", l1.model_no, l2.model_no],
      ["Price (INR)", price1, price2],
      ["CPU + Wattage Limit",
        `${l1.cpu_name} (${l1.laptop_cpu_max_w}W / ${l1.max_real_wattage_w}W = ${r1.cpu_efficiency_pct}%)`,
        `${l2.cpu_name} (${l2.laptop_cpu_max_w}W / ${l2.max_real_wattage_w}W = ${r2.cpu_efficiency_pct}%)`],
      ["GPU + TGP Limit",
        formatGpuSpec(l1, r1),
        formatGpuSpec(l2, r2)],
      ["RAM", getRamLabel(l1), getRamLabel(l2)],
      ["Storage", getStorage(l1), getStorage(l2)],
      ["Display", l1.display_specs, l2.display_specs],
      ["Battery & Adapter", `${l1.battery_wh} Wh | ${l1.adapter_w}W Adapter`, `${l2.battery_wh} Wh | ${l2.adapter_w}W Adapter`],
      ["Ports", o1.ports || "-", o2.ports || "-"],
      ["Wi-Fi / Weight", `${o1.wifi || "-"} | ${o1.weight_kg || "-"} kg`, `${o2.wifi || "-"} | ${o2.weight_kg || "-"} kg`],
    ];

    document.getElementById("specBody").innerHTML = rows.map(r => `
      <tr><td><strong>${r[0]}</strong></td><td>${r[1]}</td><td>${r[2]}</td></tr>
    `).join("");
  } catch (err) {
    alert("Failed to fetch comparison from FastAPI. Make sure uvicorn is still running.");
  }
}

function resetAll() {
  currentComparison = null;
  [1, 2].forEach(side => {
    document.getElementById(`name${side}`).value = "";
    clearFrom(side, "cpu");
  });
  const usageEl = document.getElementById("primary-usage");
  if (usageEl) usageEl.value = "balanced";

  document.getElementById("l1Title").textContent = "Laptop 1";
  document.getElementById("l2Title").textContent = "Laptop 2";
  document.getElementById("l1Score").textContent = "-- / 100";
  document.getElementById("l2Score").textContent = "-- / 100";
  document.getElementById("winnerBox").innerHTML = "Select both laptops above<br>and click Compare";
  document.getElementById("th1").textContent = "Laptop 1";
  document.getElementById("th2").textContent = "Laptop 2";
  document.getElementById("specBody").innerHTML = `<tr><td colspan="3" class="muted empty-state">No laptops compared yet.</td></tr>`;
  initCategoryBars();
}

// Boot
initCategoryBars();
setupSelector(1);
setupSelector(2);
setupUsageSelector();
loadLaptops();
