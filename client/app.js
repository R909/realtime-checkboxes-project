const socket = io("http://localhost:8080", {
  auth: {
    token: window.__socketToken || "demo-user-token"
  }
});


const grid = document.getElementById("grid");
const TOTAL = 2500;

const connStatusEl = document.getElementById("connStatus");
const syncStatusEl = document.getElementById("syncStatus");

const checkboxes = new Map();

function setConnStatus(status) {
  if (!connStatusEl) return;

  connStatusEl.textContent = status;
  connStatusEl.classList.remove(
    "status-pill--disconnected",
    "status-pill--synced",
    "status-pill--loading"
  );

  if (status.toLowerCase().includes("connected")) {
    connStatusEl.classList.add("status-pill--synced");
  } else {
    connStatusEl.classList.add("status-pill--disconnected");
  }
}

function setSyncStatus(text, variant) {
  if (!syncStatusEl) return;

  syncStatusEl.textContent = text;
  syncStatusEl.classList.remove(
    "status-pill--disconnected",
    "status-pill--synced",
    "status-pill--loading"
  );

  if (variant) syncStatusEl.classList.add(variant);
}

setConnStatus("Disconnected");
setSyncStatus("Loading…", "status-pill--loading");

socket.on("connect", () => setConnStatus("Connected"));
socket.on("disconnect", () => setConnStatus("Disconnected"));

for (let i = 0; i < TOTAL; i++) {
  const checkbox = document.createElement("input");

  checkbox.type = "checkbox";
  checkbox.dataset.id = i;

  checkbox.addEventListener("change", () => {
    socket.emit("toggle_checkbox", {
      id: Number(checkbox.dataset.id)
    });
  });

  checkboxes.set(i, checkbox);
  grid.appendChild(checkbox);
}

socket.on("initial_state", (state) => {
  state.forEach((value, index) => {
    const cb = checkboxes.get(index);

    if (cb) {
      cb.checked = value === 1;
    }
  });

  setSyncStatus("Synced", "status-pill--synced");
});


socket.on("checkbox_updated", ({ id, value }) => {
  const checkbox = checkboxes.get(id);

  if (checkbox) {
    checkbox.checked = value === 1;
  }
});
