document.addEventListener('DOMContentLoaded', () => {
    // State management
    let releaseNotes = [];
    let selectedUpdates = [];
    let currentFilter = 'all';
    let searchQuery = '';

    // DOM Elements
    const refreshBtn = document.getElementById('refresh-btn');
    const searchInput = document.getElementById('search-input');
    const filterButtons = document.querySelectorAll('.filter-btn');
    const warningBanner = document.getElementById('warning-banner');
    const warningText = document.getElementById('warning-text');
    const closeWarning = document.getElementById('close-warning');
    const feedLoader = document.getElementById('feed-loader');
    const emptyState = document.getElementById('empty-state');
    const feedContainer = document.getElementById('feed-container');
    const themeToggle = document.getElementById('theme-toggle');
    
    // Tweet bar elements
    const tweetBar = document.getElementById('tweet-bar');
    const tweetCount = document.getElementById('tweet-count');
    const tweetTextarea = document.getElementById('tweet-textarea');
    const charCount = document.getElementById('char-count');
    const cancelTweet = document.getElementById('cancel-tweet');
    const tweetBtn = document.getElementById('tweet-btn');
    const toastContainer = document.getElementById('toast-container');

    // SVG Icons Map
    const iconTemplates = {
        'feature': `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"></polygon></svg>`,
        'announcement': `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22c5.523 0 10-4.477 10-10S17.523 2 12 2 2 6.477 2 12s4.477 10 10 10z"></path><path d="M12 16v-4"></path><path d="M12 8h.01"></path></svg>`,
        'issue': `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"></path><line x1="12" y1="9" x2="12" y2="13"></line><line x1="12" y1="17" x2="12.01" y2="17"></line></svg>`,
        'deprecation': `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path><line x1="10" y1="11" x2="10" y2="17"></line><line x1="14" y1="11" x2="14" y2="17"></line></svg>`,
        'default': `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"></circle><polyline points="12 6 12 12 16 14"></polyline></svg>`
    };

    // Theme logic
    const savedTheme = localStorage.getItem('theme') || 'dark';
    document.documentElement.setAttribute('data-theme', savedTheme);

    themeToggle.addEventListener('click', () => {
        const currentTheme = document.documentElement.getAttribute('data-theme');
        const newTheme = currentTheme === 'dark' ? 'light' : 'dark';
        document.documentElement.setAttribute('data-theme', newTheme);
        localStorage.setItem('theme', newTheme);
        showToast(`Switched to ${newTheme} mode!`);
    });

    // Fetch Release Notes
    async function fetchReleaseNotes(forceRefresh = false) {
        showLoader();
        try {
            const url = `/api/release-notes${forceRefresh ? '?refresh=true' : ''}`;
            const response = await fetch(url);
            if (!response.ok) {
                throw new Error(`HTTP error! status: ${response.status}`);
            }
            const data = await response.json();
            
            releaseNotes = data.updates || [];
            
            if (data.warning) {
                showWarning(data.warning);
            } else {
                hideWarning();
            }
            
            showToast(forceRefresh ? "Feed refreshed successfully!" : "Feed loaded!");
            renderFeed();
        } catch (error) {
            console.error("Fetch error:", error);
            showWarning(`Failed to fetch release notes: ${error.message}`);
            showToast("Failed to fetch release notes.", "error");
            renderFeed();
        } finally {
            hideLoader();
        }
    }

    // Loader visibility
    function showLoader() {
        feedLoader.classList.remove('hidden');
        feedContainer.classList.add('hidden');
        emptyState.classList.add('hidden');
        refreshBtn.classList.add('loading');
        refreshBtn.disabled = true;
    }

    function hideLoader() {
        feedLoader.classList.add('hidden');
        feedContainer.classList.remove('hidden');
        refreshBtn.classList.remove('loading');
        refreshBtn.disabled = false;
    }

    // Warning Banner
    function showWarning(message) {
        warningText.textContent = message;
        warningBanner.classList.remove('hidden');
    }

    function hideWarning() {
        warningBanner.classList.add('hidden');
    }

    closeWarning.addEventListener('click', hideWarning);

    // Toast notifications
    function showToast(message, type = 'success') {
        const toast = document.createElement('div');
        toast.className = `toast ${type}`;
        toast.innerHTML = `<span class="toast-message">${message}</span>`;
        toastContainer.appendChild(toast);
        
        setTimeout(() => {
            toast.style.opacity = '0';
            setTimeout(() => toast.remove(), 300);
        }, 3000);
    }

    // Render logic
    function renderFeed() {
        feedContainer.innerHTML = '';
        
        // Filter and Search logic
        const filtered = releaseNotes.filter(update => {
            // Filter by type
            const matchesType = currentFilter === 'all' || update.type.toLowerCase() === currentFilter;
            
            // Search match
            const matchesSearch = !searchQuery || 
                update.type.toLowerCase().includes(searchQuery) ||
                update.text_snippet.toLowerCase().includes(searchQuery) ||
                update.date.toLowerCase().includes(searchQuery);
                
            return matchesType && matchesSearch;
        });

        if (filtered.length === 0) {
            emptyState.classList.remove('hidden');
            return;
        }
        emptyState.classList.add('hidden');

        // Group by Date
        const grouped = {};
        filtered.forEach(update => {
            if (!grouped[update.date]) {
                grouped[update.date] = [];
            }
            grouped[update.date].push(update);
        });

        // Generate DOM nodes
        Object.keys(grouped).forEach(date => {
            const dateGroup = document.createElement('div');
            dateGroup.className = 'date-group';
            
            dateGroup.innerHTML = `
                <div class="date-header">${date}</div>
                <div class="cards-stack"></div>
            `;
            
            const stack = dateGroup.querySelector('.cards-stack');
            
            grouped[date].forEach(update => {
                const card = document.createElement('div');
                const isSelected = selectedUpdates.some(u => u.id === update.id);
                card.className = `update-card ${isSelected ? 'selected' : ''}`;
                card.setAttribute('data-id', update.id);
                
                const uType = update.type.toLowerCase();
                const iconHTML = iconTemplates[uType] || iconTemplates['default'];
                
                card.innerHTML = `
                    <div class="card-selector">
                        <div class="checkbox-custom"></div>
                    </div>
                    <div class="card-icon-area icon-${uType}">
                        ${iconHTML}
                    </div>
                    <div class="card-content-area">
                        <div class="card-meta">
                            <span class="tag-badge badge-${uType}">${update.type}</span>
                        </div>
                        <div class="card-body">
                            ${update.content_html}
                        </div>
                    </div>
                    <div class="card-actions-area">
                        <button class="btn-card-tweet" title="Tweet this update">
                            <svg viewBox="0 0 24 24" fill="currentColor">
                                <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"/>
                            </svg>
                        </button>
                    </div>
                `;
                
                // Add event listener for selecting
                const selector = card.querySelector('.card-selector');
                selector.addEventListener('click', (e) => {
                    e.stopPropagation();
                    toggleSelectUpdate(update, card);
                });
                
                // Clicking card background triggers toggle select
                card.addEventListener('click', (e) => {
                    // Make sure we didn't click on a link
                    if (e.target.tagName !== 'A' && !card.querySelector('.btn-card-tweet').contains(e.target)) {
                        toggleSelectUpdate(update, card);
                    }
                });

                // Tweet individual update
                const tweetSingleBtn = card.querySelector('.btn-card-tweet');
                tweetSingleBtn.addEventListener('click', (e) => {
                    e.stopPropagation();
                    tweetSingle(update);
                });
                
                stack.appendChild(card);
            });
            
            feedContainer.appendChild(dateGroup);
        });
    }

    // Toggle selected update
    function toggleSelectUpdate(update, cardElement) {
        const index = selectedUpdates.findIndex(u => u.id === update.id);
        
        if (index > -1) {
            // Remove
            selectedUpdates.splice(index, 1);
            cardElement.classList.remove('selected');
        } else {
            // Add
            selectedUpdates.push(update);
            cardElement.classList.add('selected');
        }
        
        updateTweetBar();
    }

    // Update Tweet Bar details
    function updateTweetBar() {
        if (selectedUpdates.length === 0) {
            tweetBar.classList.remove('active');
            return;
        }
        
        tweetCount.textContent = selectedUpdates.length;
        
        // Generate tweet preview text
        let tweetText = '';
        if (selectedUpdates.length === 1) {
            const up = selectedUpdates[0];
            // Format nice snippet
            let cleanSnippet = up.text_snippet;
            
            // Limit characters
            const maxSnippetLen = 180;
            if (cleanSnippet.length > maxSnippetLen) {
                cleanSnippet = cleanSnippet.substring(0, maxSnippetLen) + '...';
            }
            
            tweetText = `BigQuery Update (${up.date}): ${cleanSnippet} #BigQuery #GoogleCloud\n${up.link}`;
        } else {
            // Multi updates selection summary
            tweetText = `BigQuery Updates:\n`;
            selectedUpdates.forEach(up => {
                let text = up.text_snippet;
                if (text.length > 50) text = text.substring(0, 50) + '...';
                tweetText += `• (${up.date}) ${up.type}: ${text}\n`;
            });
            // Append hashtags and generic link
            const hashtags = ` #BigQuery #GoogleCloud`;
            const mainLink = `\nhttps://docs.cloud.google.com/bigquery/docs/release-notes`;
            
            // Limit to fit 280
            const overhead = hashtags.length + mainLink.length;
            if (tweetText.length > (280 - overhead)) {
                tweetText = tweetText.substring(0, 280 - overhead - 3) + '...\n';
            }
            
            tweetText += hashtags + mainLink;
        }
        
        tweetTextarea.value = tweetText;
        updateCharCount();
        tweetBar.classList.add('active');
    }

    // Character counter
    function updateCharCount() {
        const len = tweetTextarea.value.length;
        charCount.textContent = len;
        
        if (len > 280) {
            charCount.classList.add('warning');
            tweetBtn.disabled = true;
        } else {
            charCount.classList.remove('warning');
            tweetBtn.disabled = false;
        }
    }

    tweetTextarea.addEventListener('input', updateCharCount);

    // Cancel / clear all selections
    cancelTweet.addEventListener('click', () => {
        selectedUpdates = [];
        updateTweetBar();
        // Remove class from cards
        document.querySelectorAll('.update-card.selected').forEach(c => {
            c.classList.remove('selected');
        });
        showToast("Selections cleared");
    });

    // Execute tweet compose redirect
    tweetBtn.addEventListener('click', () => {
        const text = encodeURIComponent(tweetTextarea.value);
        window.open(`https://twitter.com/intent/tweet?text=${text}`, '_blank');
        showToast("Opening X/Twitter composer...");
    });

    // Tweet single card immediately
    function tweetSingle(update) {
        let cleanSnippet = update.text_snippet;
        const maxSnippetLen = 180;
        if (cleanSnippet.length > maxSnippetLen) {
            cleanSnippet = cleanSnippet.substring(0, maxSnippetLen) + '...';
        }
        const tweetText = `BigQuery Update (${update.date}): ${cleanSnippet} #BigQuery #GoogleCloud\n${update.link}`;
        window.open(`https://twitter.com/intent/tweet?text=${encodeURIComponent(tweetText)}`, '_blank');
        showToast("Opening X/Twitter composer...");
    }

    // Refresh Feed listener
    refreshBtn.addEventListener('click', () => {
        fetchReleaseNotes(true);
    });

    // Search query listener
    let searchTimeout = null;
    searchInput.addEventListener('input', (e) => {
        searchQuery = e.target.value.toLowerCase().strip ? e.target.value.toLowerCase().trim() : e.target.value.toLowerCase();
        
        // Debounce render
        clearTimeout(searchTimeout);
        searchTimeout = setTimeout(() => {
            renderFeed();
        }, 150);
    });

    // Filter type listeners
    filterButtons.forEach(btn => {
        btn.addEventListener('click', () => {
            filterButtons.forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            
            currentFilter = btn.dataset.type;
            renderFeed();
        });
    });

    // Initialize Page
    fetchReleaseNotes(false);
});
