// Gym Tracker App
const STORAGE_KEY = 'gymTrackerData';

// Données par défaut
const defaultMachines = [
    'Développé couché',
    'Squat',
    'Soulevé de terre',
    'Tirage dorsal',
    'Presse à cuisses',
    'Curl biceps',
    'Extension triceps',
    'Élévations latérales',
    'Développé militaire',
    'Rowing barre'
];

// État de l'app
let machines = [];
let currentMachine = null;
let currentSets = [];

// Initialisation
document.addEventListener('DOMContentLoaded', () => {
    loadData();
    document.getElementById('current-date').textContent = formatDate(new Date());
    renderMachines();
});

// Chargement des données
function loadData() {
    const data = localStorage.getItem(STORAGE_KEY);
    if (data) {
        machines = JSON.parse(data);
    } else {
        // Première utilisation - créer les machines par défaut
        machines = defaultMachines.map(name => ({
            id: Date.now() + Math.random(),
            name: name,
            sessions: []
        }));
        saveData();
    }
}

// Sauvegarde
function saveData() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(machines));
}

// Formatage date
function formatDate(date) {
    return new Date(date).toLocaleDateString('fr-FR', {
        day: 'numeric',
        month: 'long',
        year: 'numeric'
    });
}

// Afficher la liste des machines
function renderMachines() {
    const container = document.getElementById('machines-list');
    container.innerHTML = '';
    
    machines.forEach(machine => {
        const card = document.createElement('div');
        card.className = 'machine-card';
        
        const lastSession = machine.sessions[machine.sessions.length - 1];
        const lastSessionText = lastSession 
            ? `Dernière séance: ${formatDate(lastSession.date)}` 
            : 'Aucune séance';
        
        card.innerHTML = `
            <div>
                <div class="name">${machine.name}</div>
                <div class="last-session">${lastSessionText}</div>
            </div>
            <div class="arrow">→</div>
        `;
        
        card.onclick = () => showMachineDetail(machine);
        container.appendChild(card);
    });
}

// Ajouter une nouvelle machine
function addMachine() {
    const input = document.getElementById('new-machine-name');
    const name = input.value.trim();
    
    if (!name) return;
    
    machines.push({
        id: Date.now(),
        name: name,
        sessions: []
    });
    
    saveData();
    input.value = '';
    renderMachines();
}

// Afficher le détail d'une machine
function showMachineDetail(machine) {
    currentMachine = machine;
    currentSets = [{ reps: '', weight: '' }];
    
    document.getElementById('machine-name').textContent = machine.name;
    document.getElementById('current-date').textContent = formatDate(new Date());
    
    renderSets();
    renderHistory();
    
    document.getElementById('machines-view').classList.remove('active');
    document.getElementById('machine-detail-view').classList.add('active');
}

// Retour à la liste
function showMachines() {
    document.getElementById('machine-detail-view').classList.remove('active');
    document.getElementById('machines-view').classList.add('active');
    renderMachines();
}

// Afficher les séries actuelles
function renderSets() {
    const container = document.getElementById('sets-container');
    container.innerHTML = '';
    
    currentSets.forEach((set, index) => {
        const row = document.createElement('div');
        row.className = 'set-row';
        row.innerHTML = `
            <span class="set-number">${index + 1}</span>
            <input type="number" placeholder="Répétitions" value="${set.reps}" 
                   onchange="updateSet(${index}, 'reps', this.value)">
            <span class="label">reps</span>
            <input type="number" placeholder="Poids" value="${set.weight}" 
                   onchange="updateSet(${index}, 'weight', this.value)">
            <span class="label">kg</span>
            ${currentSets.length > 1 ? `<button class="delete-set" onclick="deleteSet(${index})">×</button>` : ''}
        `;
        container.appendChild(row);
    });
}

// Mettre à jour une série
function updateSet(index, field, value) {
    currentSets[index][field] = value;
}

// Ajouter une série
function addSet() {
    currentSets.push({ reps: '', weight: '' });
    renderSets();
}

// Supprimer une série
function deleteSet(index) {
    currentSets.splice(index, 1);
    renderSets();
}

// Sauvegarder la séance
function saveSession() {
    // Vérifier qu'il y a des données
    const validSets = currentSets.filter(s => s.reps && s.weight);
    if (validSets.length === 0) {
        alert('Ajoute au moins une série avec reps et poids !');
        return;
    }
    
    const session = {
        date: new Date().toISOString(),
        sets: validSets.map(s => ({
            reps: parseInt(s.reps),
            weight: parseFloat(s.weight)
        }))
    };
    
    currentMachine.sessions.push(session);
    saveData();
    
    // Réinitialiser pour nouvelle séance
    currentSets = [{ reps: '', weight: '' }];
    renderSets();
    renderHistory();
    
    // Feedback
    const btn = document.querySelector('.save-btn');
    const originalText = btn.textContent;
    btn.textContent = '✅ Sauvegardé !';
    btn.style.background = '#2ed573';
    setTimeout(() => {
        btn.textContent = originalText;
        btn.style.background = '';
    }, 1500);
}

// Afficher l'historique
function renderHistory() {
    const container = document.getElementById('history-list');
    
    if (currentMachine.sessions.length === 0) {
        container.innerHTML = '<div class="no-history">Aucune séance enregistrée</div>';
        return;
    }
    
    // Afficher les sessions en ordre inverse (plus récente en premier)
    const sessions = [...currentMachine.sessions].reverse();
    
    container.innerHTML = sessions.map(session => `
        <div class="history-item">
            <div class="history-date">${formatDate(session.date)}</div>
            <div class="history-sets">
                ${session.sets.map((set, i) => `
                    <span class="history-set">S${i+1}: ${set.reps}×${set.weight}kg</span>
                `).join('')}
            </div>
        </div>
    `).join('');
}

// Gestion de la touche Entrée pour ajouter une machine
document.getElementById('new-machine-name')?.addEventListener('keypress', (e) => {
    if (e.key === 'Enter') addMachine();
});
