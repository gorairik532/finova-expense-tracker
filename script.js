/* =====================================
   FINOVA - PERSONAL FINANCE TRACKER
   ===================================== */

// ---------- DATA STORAGE ----------

function loadData(key) {
  try {
    const data = JSON.parse(localStorage.getItem(key));
    return Array.isArray(data) ? data : [];
  } catch {
    return [];
  }
}

let transactions = loadData("finovaTransactions");
let budgets = loadData("finovaBudgets");
let goals = loadData("finovaGoals");

let overviewChart = null;
let categoryChart = null;

const $ = id => document.getElementById(id);

const money = amount =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2
  }).format(amount);

const makeId = () =>
  crypto.randomUUID
    ? crypto.randomUUID()
    : Date.now().toString(36) + Math.random().toString(36).slice(2);

function saveData() {
  localStorage.setItem("finovaTransactions", JSON.stringify(transactions));
  localStorage.setItem("finovaBudgets", JSON.stringify(budgets));
  localStorage.setItem("finovaGoals", JSON.stringify(goals));
}

function currentMonth(t) {
  const date = new Date(t.date + "T00:00:00");
  const now = new Date();

  return date.getMonth() === now.getMonth() &&
         date.getFullYear() === now.getFullYear();
}

// ---------- DASHBOARD ----------

function updateDashboard() {
  const income = transactions
    .filter(t => t.type === "income")
    .reduce((sum, t) => sum + Number(t.amount), 0);

  const expenses = transactions
    .filter(t => t.type === "expense")
    .reduce((sum, t) => sum + Number(t.amount), 0);

  $("totalIncome").textContent = money(income);
  $("totalExpenses").textContent = money(expenses);
  $("totalBalance").textContent = money(income - expenses);
  $("transactionCount").textContent = transactions.length;

  renderTransactions();
  updateCategoryFilter();
  updateCharts();
  updateBudgetList();
  updateGoalList();
}

// ---------- TRANSACTIONS ----------

function renderTransactions() {
  const search = $("searchInput").value.toLowerCase().trim();
  const type = $("typeFilter").value;
  const category = $("categoryFilter").value;

  const filtered = transactions
    .filter(t => {
      const matchesSearch =
        t.name.toLowerCase().includes(search) ||
        t.category.toLowerCase().includes(search);

      const matchesType = type === "all" || t.type === type;
      const matchesCategory = category === "all" || t.category === category;

      return matchesSearch && matchesType && matchesCategory;
    })
    .sort((a, b) => new Date(b.date) - new Date(a.date));

  $("transactionList").innerHTML = "";

  $("emptyState").style.display =
    filtered.length === 0 ? "block" : "none";

  filtered.forEach(t => {
    const row = document.createElement("tr");

    const name = document.createElement("td");
    name.textContent = t.name;

    const categoryCell = document.createElement("td");
    categoryCell.textContent = t.category;

    const date = document.createElement("td");
    date.textContent = new Date(t.date + "T00:00:00")
      .toLocaleDateString("en-IN");

    const typeCell = document.createElement("td");
    typeCell.textContent = t.type;
    typeCell.className = t.type;

    const amount = document.createElement("td");
    amount.textContent =
      (t.type === "income" ? "+" : "-") + money(t.amount);
    amount.className = t.type;

    const actions = document.createElement("td");

    const edit = document.createElement("button");
    edit.textContent = "Edit";
    edit.addEventListener("click", () => editTransaction(t.id));

    const remove = document.createElement("button");
    remove.textContent = "Delete";
    remove.addEventListener("click", () => deleteTransaction(t.id));

    actions.append(edit, remove);
    row.append(name, categoryCell, date, typeCell, amount, actions);

    $("transactionList").appendChild(row);
  });
}

function updateCategoryFilter() {
  const select = $("categoryFilter");
  const previous = select.value;

  const categories = [...new Set(
    transactions.map(t => t.category)
  )].sort();

  select.innerHTML = '<option value="all">All Categories</option>';

  categories.forEach(category => {
    const option = document.createElement("option");
    option.value = category;
    option.textContent = category;
    select.appendChild(option);
  });

  select.value = categories.includes(previous) ? previous : "all";
}

function openModal(transaction = null) {
  $("transactionForm").reset();

  $("transactionId").value = transaction ? transaction.id : "";

  $("modalTitle").textContent =
    transaction ? "Edit Transaction" : "Add Transaction";

  if (transaction) {
    $("transactionName").value = transaction.name;
    $("transactionAmount").value = transaction.amount;
    $("transactionType").value = transaction.type;
    $("transactionCategory").value = transaction.category;
    $("transactionDate").value = transaction.date;
  } else {
    $("transactionDate").value =
      new Date().toLocaleDateString("en-CA");
  }

  $("transactionModal").classList.add("show");
}

function closeModal() {
  $("transactionModal").classList.remove("show");
}

function editTransaction(id) {
  const transaction = transactions.find(t => t.id === id);

  if (transaction) openModal(transaction);
}

function deleteTransaction(id) {
  if (!confirm("Are you sure you want to delete this transaction?")) {
    return;
  }

  transactions = transactions.filter(t => t.id !== id);

  saveData();
  updateDashboard();
}

// ---------- SAVE TRANSACTION ----------

$("transactionForm").addEventListener("submit", event => {
  event.preventDefault();

  const id = $("transactionId").value;
  const name = $("transactionName").value.trim();
  const amount = Number($("transactionAmount").value);
  const type = $("transactionType").value;
  const category = $("transactionCategory").value;
  const date = $("transactionDate").value;

  if (!name || !Number.isFinite(amount) || amount <= 0 || !date) {
    alert("Please enter valid transaction details.");
    return;
  }

  const transaction = {
    id: id || makeId(),
    name,
    amount,
    type,
    category,
    date
  };

  if (id) {
    transactions = transactions.map(t =>
      t.id === id ? transaction : t
    );
  } else {
    transactions.push(transaction);
  }

  saveData();
  updateDashboard();
  closeModal();
});

// ---------- FINANCIAL CHARTS ----------

function updateCharts() {
  if (typeof Chart === "undefined") {
    console.error("Chart.js could not be loaded.");
    return;
  }

  const period = Number($("chartPeriod").value);
  const months = [];
  const incomeData = [];
  const expenseData = [];

  for (let i = period - 1; i >= 0; i--) {
    const date = new Date();
    date.setDate(1);
    date.setMonth(date.getMonth() - i);

    const month = date.getMonth();
    const year = date.getFullYear();

    months.push(date.toLocaleDateString("en-IN", {
      month: "short",
      year: "2-digit"
    }));

    const monthly = transactions.filter(t => {
      const d = new Date(t.date + "T00:00:00");

      return d.getMonth() === month &&
             d.getFullYear() === year;
    });

    incomeData.push(
      monthly.filter(t => t.type === "income")
        .reduce((sum, t) => sum + Number(t.amount), 0)
    );

    expenseData.push(
      monthly.filter(t => t.type === "expense")
        .reduce((sum, t) => sum + Number(t.amount), 0)
    );
  }

  if (overviewChart) overviewChart.destroy();

  overviewChart = new Chart($("overviewChart"), {
    type: "bar",
    data: {
      labels: months,
      datasets: [
        {
          label: "Income",
          data: incomeData,
          backgroundColor: "#39d6a0",
          borderRadius: 6
        },
        {
          label: "Expenses",
          data: expenseData,
          backgroundColor: "#8b7cff",
          borderRadius: 6
        }
      ]
    },
    options: {
      responsive: true,
      plugins: {
        legend: {
          labels: { color: "#aeb7ce" }
        }
      },
      scales: {
        x: {
          ticks: { color: "#8993ad" },
          grid: { display: false }
        },
        y: {
          beginAtZero: true,
          ticks: { color: "#8993ad" },
          grid: { color: "rgba(255,255,255,0.06)" }
        }
      }
    }
  });

  const categoryTotals = {};

  transactions
    .filter(t => t.type === "expense")
    .forEach(t => {
      categoryTotals[t.category] =
        (categoryTotals[t.category] || 0) + Number(t.amount);
    });

  if (categoryChart) categoryChart.destroy();

  const hasExpenses = Object.keys(categoryTotals).length > 0;

  categoryChart = new Chart($("categoryChart"), {
    type: "doughnut",
    data: {
      labels: hasExpenses
        ? Object.keys(categoryTotals)
        : ["No expenses yet"],
      datasets: [{
        data: hasExpenses
          ? Object.values(categoryTotals)
          : [1],
        backgroundColor: [
          "#8b7cff", "#39d6a0", "#ff7085",
          "#ffbd69", "#54b7ff", "#d77cff",
          "#f4e06d", "#6bd5cc"
        ],
        borderWidth: 0
      }]
    },
    options: {
      responsive: true,
      plugins: {
        legend: {
          position: "bottom",
          labels: { color: "#aeb7ce" }
        }
      }
    }
  });
}

// ---------- MONTHLY BUDGETS ----------

function updateBudgetList() {
  const container = $("budgetList");
  container.innerHTML = "";

  if (budgets.length === 0) {
    container.textContent = "No budgets created yet.";
    return;
  }

  budgets.forEach(budget => {
    const spent = transactions
      .filter(t =>
        t.type === "expense" &&
        t.category === budget.category &&
        currentMonth(t)
      )
      .reduce((sum, t) => sum + Number(t.amount), 0);

    const percent = (spent / budget.limit) * 100;
    const remaining = budget.limit - spent;

    const item = document.createElement("div");
    item.style.marginBottom = "22px";

    const heading = document.createElement("div");
    heading.style.display = "flex";
    heading.style.justifyContent = "space-between";
    heading.style.marginBottom = "10px";

    const title = document.createElement("strong");
    title.textContent = budget.category;
    title.style.fontSize = "12px";

    const amount = document.createElement("span");
    amount.textContent =
      `${money(spent)} / ${money(budget.limit)}`;
    amount.style.fontSize = "11px";

    heading.append(title, amount);

    const track = document.createElement("div");
    track.style.height = "9px";
    track.style.background = "#29334d";
    track.style.borderRadius = "20px";
    track.style.overflow = "hidden";

    const bar = document.createElement("div");
    bar.style.width = Math.min(percent, 100) + "%";
    bar.style.height = "100%";
    bar.style.background =
      percent >= 100 ? "#ff7085" :
      percent >= 80 ? "#ffbd69" : "#8b7cff";
    bar.style.borderRadius = "20px";

    track.appendChild(bar);

    const info = document.createElement("p");
    info.style.fontSize = "10px";
    info.style.marginTop = "8px";

    if (remaining < 0) {
      info.textContent = `${money(Math.abs(remaining))} over budget`;
      info.style.color = "#ff7085";
    } else {
      info.textContent = `${money(remaining)} remaining`;
      info.style.color = "#8993ad";
    }

    const remove = document.createElement("button");
    remove.textContent = "Delete Budget";
    remove.style.background = "transparent";
    remove.style.color = "#ff7085";
    remove.style.fontSize = "10px";
    remove.style.marginTop = "8px";

    remove.addEventListener("click", () => {
      if (!confirm("Delete this budget?")) return;

      budgets = budgets.filter(b => b.id !== budget.id);
      saveData();
      updateDashboard();
    });

    item.append(heading, track, info, remove);
    container.appendChild(item);
  });
}

function addBudget() {
  const category = prompt(
    "Enter category for your monthly budget:\nFood, Shopping, Transport, Bills, Education, Entertainment, Health, Other"
  );

  if (!category || !category.trim()) return;

  const cleanCategory = category.trim();

  const limit = Number(prompt(
    `Enter monthly budget for ${cleanCategory} (₹):`
  ));

  if (!Number.isFinite(limit) || limit <= 0) {
    alert("Please enter a valid budget amount.");
    return;
  }

  const existing = budgets.find(b =>
    b.category.toLowerCase() === cleanCategory.toLowerCase()
  );

  if (existing) {
    existing.limit = limit;
  } else {
    budgets.push({
      id: makeId(),
      category: cleanCategory,
      limit
    });
  }

  saveData();
  updateDashboard();

  alert("Monthly budget saved successfully!");
}

// ---------- SAVINGS GOALS ----------

function updateGoalList() {
  const container = $("goalList");
  container.innerHTML = "";

  if (goals.length === 0) {
    container.textContent = "No savings goals created yet.";
    return;
  }

  goals.forEach(goal => {
    const percent = Math.min(
      (goal.saved / goal.target) * 100,
      100
    );

    const item = document.createElement("div");
    item.style.marginBottom = "22px";

    const heading = document.createElement("div");
    heading.style.display = "flex";
    heading.style.justifyContent = "space-between";
    heading.style.marginBottom = "10px";

    const title = document.createElement("strong");
    title.textContent = goal.name;
    title.style.fontSize = "12px";

    const percentage = document.createElement("span");
    percentage.textContent = Math.round(percent) + "%";
    percentage.style.color = "#39d6a0";
    percentage.style.fontSize = "11px";

    heading.append(title, percentage);

    const track = document.createElement("div");
    track.style.height = "9px";
    track.style.background = "#29334d";
    track.style.borderRadius = "20px";
    track.style.overflow = "hidden";

    const bar = document.createElement("div");
    bar.style.width = percent + "%";
    bar.style.height = "100%";
    bar.style.background = "#39d6a0";
    bar.style.borderRadius = "20px";

    track.appendChild(bar);

    const info = document.createElement("p");
    info.style.fontSize = "10px";
    info.style.color = "#8993ad";
    info.style.marginTop = "8px";
    info.textContent =
      `${money(goal.saved)} saved of ${money(goal.target)}`;

    const actions = document.createElement("div");
    actions.style.display = "flex";
    actions.style.gap = "15px";
    actions.style.marginTop = "10px";

    const add = document.createElement("button");
    add.textContent = "+ Add Savings";
    add.style.background = "transparent";
    add.style.color = "#39d6a0";
    add.style.fontSize = "11px";

    add.addEventListener("click", () => {
      if (goal.saved >= goal.target) {
        alert("Congratulations! You've already reached this goal.");
        return;
      }

      const amount = Number(prompt(
        `How much do you want to add to ${goal.name}? (₹)`
      ));

      if (!Number.isFinite(amount) || amount <= 0) {
        alert("Please enter a valid amount.");
        return;
      }

      goal.saved = Math.min(goal.saved + amount, goal.target);

      saveData();
      updateDashboard();

      if (goal.saved >= goal.target) {
        alert("Congratulations! Savings goal completed! 🎉");
      }
    });

    const remove = document.createElement("button");
    remove.textContent = "Delete";
    remove.style.background = "transparent";
    remove.style.color = "#ff7085";
    remove.style.fontSize = "11px";

    remove.addEventListener("click", () => {
      if (!confirm("Delete this savings goal?")) return;

      goals = goals.filter(g => g.id !== goal.id);
      saveData();
      updateDashboard();
    });

    actions.append(add, remove);
    item.append(heading, track, info, actions);
    container.appendChild(item);
  });
}

function addGoal() {
  const name = prompt("What are you saving for?");

  if (!name || !name.trim()) return;

  const target = Number(prompt(
    `Enter your savings target for ${name.trim()} (₹):`
  ));

  if (!Number.isFinite(target) || target <= 0) {
    alert("Please enter a valid savings target.");
    return;
  }

  goals.push({
    id: makeId(),
    name: name.trim(),
    target,
    saved: 0
  });

  saveData();
  updateDashboard();

  alert("Savings goal created successfully! 🎯");
}

// ---------- CSV EXPORT ----------

function exportCSV() {
  if (transactions.length === 0) {
    alert("No transactions available to export.");
    return;
  }

  const escapeCSV = value =>
    '"' + String(value).replace(/"/g, '""') + '"';

  const rows = [
    ["Description", "Amount", "Type", "Category", "Date"],
    ...transactions.map(t => [
      t.name,
      t.amount,
      t.type,
      t.category,
      t.date
    ])
  ];

  const csv = rows
    .map(row => row.map(escapeCSV).join(","))
    .join("\n");

  const blob = new Blob(["\uFEFF" + csv], {
    type: "text/csv;charset=utf-8;"
  });

  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");

  link.href = url;
  link.download = "finova-transactions.csv";
  link.click();

  URL.revokeObjectURL(url);
}

// ---------- EVENT LISTENERS ----------

$("addTransactionBtn").addEventListener("click", () => openModal());

$("closeModalBtn").addEventListener("click", closeModal);
$("cancelModalBtn").addEventListener("click", closeModal);

$("transactionModal").addEventListener("click", event => {
  if (event.target === $("transactionModal")) closeModal();
});

document.addEventListener("keydown", event => {
  if (event.key === "Escape") closeModal();
});

$("searchInput").addEventListener("input", renderTransactions);
$("typeFilter").addEventListener("change", renderTransactions);
$("categoryFilter").addEventListener("change", renderTransactions);
$("chartPeriod").addEventListener("change", updateCharts);

$("exportBtn").addEventListener("click", exportCSV);

$("viewAllBtn").addEventListener("click", () => {
  $("searchInput").value = "";
  $("typeFilter").value = "all";
  $("categoryFilter").value = "all";
  renderTransactions();
});

$("addBudgetBtn").addEventListener("click", addBudget);
$("addGoalBtn").addEventListener("click", addGoal);

// ---------- START FINOVA ----------

updateDashboard();

console.log("Finova is running successfully! 🚀");