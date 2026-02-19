// Gym Tracker App - Backend Version
const API_URL = '';

// État de l'app
let machines = [];
let currentMachine = null;
let currentSets = [];

// Helper pour les requêtes API
async function apiFetch(url, options = {}) {
    const response = await fetch(API_URL + url, {
        ...options,
        headers: {
            'Content-Type': 'application/json',
            ...options.headers
        },
        credentials: 'same-origin'
    });
    if (!response.ok) throw new Error('API Error');
    return response.json();
}

// Initialisation
document.addEventListener('DOMContentLoaded', () => {
    document.getElementById('current-date').textContent = formatDate(new Date());
    loadMachines();
});

// Formatage date
function formatDate(date) {
    return new Date(date).toLocaleDateString('fr-FR', {
        day: 'numeric',
        month: 'long',
        year: 'numeric'
    });
}

// Charger les machines
async function loadMachines() {
    try {
        machines = await apiFetch('/api/machines');
        renderMachines();
    } catch (err) {
        console.error('Failed to load machines', err);
    }
}

// Afficher la liste des machines
function renderMachines() {
    const container = document.getElementById('machines-list');
    container.innerHTML = '';
    
    machines.forEach(machine => {
        const card = document.createElement('div');
        card.className = 'machine-card';
        
        const lastSessionText = machine.last_session 
            ? `Dernière séance: ${formatDate(machine.last_session)}` 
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
async function addMachine() {
    const input = document.getElementById('new-machine-name');
    const name = input.value.trim();
    
    if (!name) return;
    
    try {
        await apiFetch('/api/machines', {
            method: 'POST',
            body: JSON.stringify({ name })
        });
        input.value = '';
        loadMachines();
    } catch (err) {
        alert('Erreur lors de l\'ajout');
    }
}

// Afficher le détail d'une machine
async function showMachineDetail(machine) {
    currentMachine = machine;
    currentSets = [{ reps: '', weight: '' }];
    
    document.getElementById('machine-name').textContent = machine.name;
    document.getElementById('current-date').textContent = formatDate(new Date());
    
    renderSets();
    await loadHistory(machine.id);
    
    document.getElementById('machines-view').classList.remove('active');
    document.getElementById('stats-view').classList.remove('active');
    document.getElementById('machine-detail-view').classList.add('active');
}

// Charger l'historique
async function loadHistory(machineId) {
    try {
        const sessions = await apiFetch(`/api/machines/${machineId}/sessions`);
        renderHistory(sessions);
    } catch (err) {
        console.error('Failed to load history', err);
        document.getElementById('history-list').innerHTML = '<div class="no-history">Erreur de chargement</div>';
    }
}

// Retour à la liste
function showMachines() {
    document.getElementById('machine-detail-view').classList.remove('active');
    document.getElementById('stats-view').classList.remove('active');
    document.getElementById('machines-view').classList.add('active');
    loadMachines();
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
async function saveSession() {
    const validSets = currentSets.filter(s => s.reps && s.weight);
    if (validSets.length === 0) {
        alert('Ajoute au moins une série avec reps et poids !');
        return;
    }
    
    try {
        await apiFetch(`/api/machines/${currentMachine.id}/sessions`, {
        method: 'POST',
            body: JSON.stringify({
                sets: validSets.map(s => ({ reps: parseInt(s.reps), weight: parseFloat(s.weight) })),
                date: new Date().toISOString().split('T')[0]
            })
        });
        
        currentSets = [{ reps: '', weight: '' }];
        renderSets();
        await loadHistory(currentMachine.id);
        
        const btn = document.querySelector('.save-btn');
        btn.textContent = '✅ Sauvegardé !';
        setTimeout(() => btn.textContent = '💾 Sauvegarder la séance', 1500);
    } catch (err) {
        alert('Erreur lors de la sauvegarde');
    }
}

// Afficher l'historique
function renderHistory(sessions) {
    const container = document.getElementById('history-list');
    
    if (sessions.length === 0) {
        container.innerHTML = '<div class="no-history">Aucune séance enregistrée</div>';
        return;
    }
    
    container.innerHTML = sessions.map(session => `
        <div class="history-item">
            <div class="history-date">${formatDate(session.session_date)}</div>
            <div class="history-sets">
                ${session.sets.map((set, i) => `
                    <span class="history-set">S${set.set_number}: ${set.reps}×${set.weight}kg</span>
                `).join('')}
            </div>
        </div>
    `).join('');
}

// Supprimer la machine actuelle
async function deleteCurrentMachine() {
    if (!confirm(`Supprimer "${currentMachine.name}" et tout son historique ?`)) return;
    
    try {
        await apiFetch(`/api/machines/${currentMachine.id}`, { method: 'DELETE' });
        showMachines();
    } catch (err) {
        alert('Erreur lors de la suppression');
    }
}

// Afficher les statistiques
async function showStats() {
    if (!currentMachine) return;
    
    document.getElementById('stats-machine-name').textContent = `📈 ${currentMachine.name}`;
    
    try {
        const stats = await apiFetch(`/api/machines/${currentMachine.id}/stats`);
        
        document.getElementById('stat-sessions').textContent = stats.totalSessions;
        document.getElementById('stat-sets').textContent = stats.totalSets;
        document.getElementById('stat-max').textContent = stats.maxWeight;
        document.getElementById('stat-avg').textContent = stats.avgWeight;
        
        renderProgression(stats.progression);
        
        document.getElementById('machine-detail-view').classList.remove('active');
        document.getElementById('stats-view').classList.add('active');
    } catch (err) {
        alert('Erreur lors du chargement des stats');
    }
}

// Afficher le graphique de progression
function renderProgression(progression) {
    const container = document.getElementById('progression-chart');
    
    if (progression.length === 0) {
        container.innerHTML = '<div class="no-history">Pas assez de données</div>';
        return;
    }
    
    const maxWeight = Math.max(...progression.map(p => p.maxWeight));
    const minWeight = Math.min(...progression.map(p => p.maxWeight));
    const range = maxWeight - minWeight || 1;
    
    container.innerHTML = `
        <div class="chart-container">
            ${progression.map((p, i) => {
                const height = ((p.maxWeight - minWeight) / range * 60) + 20;
                return `
                    <div class="chart-bar-wrapper">
                        <div class="chart-bar" style="height: ${height}%"></div>
                        <div class="chart-value">${p.maxWeight}kg</div>
                        <div class="chart-date">${new Date(p.date).toLocaleDateString('fr-FR', {day:'numeric', month:'short'})}</div>
                    </div>
                `;
            }).join('')}
        </div>
    `;
}

// Gestion de la touche Entrée
document.getElementById('new-machine-name')?.addEventListener('keypress', (e) => {
    if (e.key === 'Enter') addMachine();
});
