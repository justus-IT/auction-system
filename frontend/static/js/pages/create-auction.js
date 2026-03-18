/**
 * create-auction.js - Create and edit auction form with image preview and AI assistance.
 */

const CreateAuctionPage = (() => {
  let categories = [];
  let editId = null;

  async function render(container, params = {}) {
    if (!Auth.isLoggedIn()) {
      App.navigate('login');
      return;
    }

    editId = params.edit || null;
    let existingAuction = null;

    if (editId) {
      try {
        const response = await API.auctions.get(editId);
        existingAuction = response.auction;
      } catch {
        Toast.show('Auction not found', 'error');
        App.navigate('my-auctions');
        return;
      }
    }

    try {
      const response = await API.auctions.categories();
      categories = response.categories;
    } catch {
      categories = [];
    }

    const auction = existingAuction;
    container.innerHTML = `
      <div class="page" style="max-width:760px">
        <div class="breadcrumb">
          <a onclick="App.navigate('home')">Home</a>
          <span class="sep">/</span>
          <a onclick="App.navigate('my-auctions')">My Auctions</a>
          <span class="sep">/</span>
          <span class="current">${editId ? 'Edit Auction' : 'Create Auction'}</span>
        </div>

        <div class="section-header">
          <div>
            <h1 class="section-title">${editId ? '<i class="fas fa-pen" style="color:#3B82F6"></i> Edit Auction' : '<i class="fas fa-tag" style="color:#3B82F6"></i> List an Item'}</h1>
            <p class="section-subtitle">${editId ? 'Update your auction details' : 'Create a new auction listing and start receiving bids'}</p>
          </div>
        </div>

        <div class="card">
          <div class="card-body">
            <form id="auctionForm" onsubmit="CreateAuctionPage.submit(event)">
              <div class="alert alert-info" style="margin-bottom:1.5rem">
                <i class="fas fa-wand-magic-sparkles"></i>
                <div style="display:flex;justify-content:space-between;gap:1rem;align-items:center;flex-wrap:wrap;width:100%">
                  <div>
                    <strong>AI Listing Assistant</strong><br />
                    Generate a stronger description and suggested category from your draft.
                  </div>
                  <button type="button" class="btn btn-ghost" id="aiGenerateBtn" onclick="CreateAuctionPage.generateWithAI()">
                    <i class="fas fa-robot"></i> Generate with AI
                  </button>
                </div>
              </div>

              <div class="form-group">
                <label class="form-label">Auction Image</label>
                <div class="image-upload-area" id="uploadArea">
                  <input type="file" id="imageInput" name="images" accept="image/*" multiple
                         onchange="CreateAuctionPage.previewImage(event)" />
                  <div id="uploadPlaceholder">
                    <div class="upload-icon"><i class="fas fa-cloud-upload-alt"></i></div>
                    <div class="upload-text">Click or drag and drop images</div>
                    <div class="upload-hint">PNG, JPG, WEBP up to 16MB each, up to 8 photos</div>
                  </div>
                </div>
                <div id="previewGrid" style="display:grid;grid-template-columns:repeat(auto-fill,minmax(120px,1fr));gap:0.75rem;margin-top:0.75rem">
                  ${renderExistingPreviews(auction)}
                </div>
                <div class="form-hint">Add multiple angles to show condition, damage, interior, exterior, or accessories.</div>
              </div>

              <div class="form-group">
                <label class="form-label">Title <span>*</span></label>
                <input type="text" name="title" class="form-control" required maxlength="120"
                       placeholder="e.g. Vintage Rolex Submariner 1969"
                       value="${Utils.escapeHtml(auction?.title || '')}" />
                <div class="form-hint">Be specific and descriptive (max 120 characters)</div>
              </div>

              <div class="form-group">
                <label class="form-label">Description <span>*</span></label>
                <textarea name="description" class="form-control" required rows="5" maxlength="3000"
                          placeholder="Describe the item in detail: condition, features, included accessories...">${Utils.escapeHtml(auction?.description || '')}</textarea>
                <div class="form-hint">Detailed descriptions attract more bids</div>
              </div>

              <div id="aiSuggestionBox" class="alert alert-success hidden" style="margin-bottom:1rem">
                <i class="fas fa-lightbulb"></i>
                <span id="aiSuggestionText"></span>
              </div>

              <div class="form-group">
                <label class="form-label">Category</label>
                <select name="category_id" class="form-control" id="categorySelect">
                  <option value="">- Select a category -</option>
                  ${categories.map((category) => `
                    <option value="${category.id}" ${auction?.category_id == category.id ? 'selected' : ''}>
                      ${category.icon} ${Utils.escapeHtml(category.name)}
                    </option>
                  `).join('')}
                </select>
              </div>

              <div class="input-group">
                <div class="form-group">
                  <label class="form-label">Starting Price (KSH) <span>*</span></label>
                  <input type="number" name="starting_price" class="form-control" required
                         min="0.01" step="0.01" placeholder="0.00"
                         value="${auction?.starting_price || ''}"
                         ${editId ? 'disabled title="Cannot change price after creation"' : ''} />
                  <div class="form-hint">The minimum opening bid</div>
                </div>
                <div class="form-group">
                  <label class="form-label">Min Bid Increment (KSH) <span>*</span></label>
                  <input type="number" name="min_increment" class="form-control" required
                         min="0.01" step="0.01" placeholder="1.00"
                         value="${auction?.min_increment || '1.00'}"
                         ${editId ? 'disabled' : ''} />
                  <div class="form-hint">Each bid must exceed current by this amount</div>
                </div>
              </div>

              ${!editId ? `
              <div class="form-group">
                <label class="form-label">Reserve Price (KSH) <span style="color:var(--text-muted);font-weight:400">(optional)</span></label>
                <input type="number" name="reserve_price" class="form-control"
                       min="0.01" step="0.01" placeholder="Leave blank for no reserve" />
                <div class="form-hint">Minimum price you will accept (not shown to bidders)</div>
              </div>
              ` : ''}

              ${!editId ? `
              <div class="form-group">
                <label class="form-label">Auction Duration <span>*</span></label>
                <select name="duration_hours" class="form-control" required>
                  <option value="1">1 hour (test)</option>
                  <option value="12">12 hours</option>
                  <option value="24" selected>1 day</option>
                  <option value="48">2 days</option>
                  <option value="72">3 days</option>
                  <option value="120">5 days</option>
                  <option value="168">7 days</option>
                  <option value="240">10 days</option>
                  <option value="336">14 days</option>
                  <option value="720">30 days</option>
                </select>
              </div>
              ` : ''}

              <div id="formError" class="alert alert-danger hidden">
                <i class="fas fa-exclamation-circle"></i>
                <span id="formErrorMsg"></span>
              </div>

              <div style="display:flex;gap:1rem;justify-content:flex-end;margin-top:1.5rem">
                <button type="button" class="btn btn-ghost" onclick="App.navigate('my-auctions')">Cancel</button>
                <button type="submit" class="btn btn-primary btn-lg" id="submitBtn">
                  <i class="fas fa-${editId ? 'save' : 'gavel'}"></i>
                  ${editId ? 'Save Changes' : 'Create Auction'}
                </button>
              </div>
            </form>
          </div>
        </div>
      </div>
    `;

    const uploadArea = document.getElementById('uploadArea');
    uploadArea?.addEventListener('dragover', (event) => {
      event.preventDefault();
      uploadArea.classList.add('dragover');
    });
    uploadArea?.addEventListener('dragleave', () => uploadArea.classList.remove('dragover'));
    uploadArea?.addEventListener('drop', (event) => {
      event.preventDefault();
      uploadArea.classList.remove('dragover');
      const files = Array.from(event.dataTransfer.files || []).slice(0, 8);
      if (files.length) {
        const input = document.getElementById('imageInput');
        const transfer = new DataTransfer();
        files.forEach((file) => transfer.items.add(file));
        input.files = transfer.files;
        previewImage({ target: input });
      }
    });
  }

  function previewImage(event) {
    const placeholder = document.getElementById('uploadPlaceholder');
    const previewGrid = document.getElementById('previewGrid');
    const files = Array.from(event.target.files || []).slice(0, 8);
    if (!files.length || !previewGrid) return;

    previewGrid.innerHTML = '';
    files.forEach((file, index) => {
      const reader = new FileReader();
      reader.onload = (loadEvent) => {
        const label = index === 0 ? 'Primary' : `Photo ${index + 1}`;
        const card = document.createElement('div');
        card.innerHTML = `
          <div style="position:relative;border-radius:12px;overflow:hidden;border:1px solid var(--border-color);background:var(--bg-card)">
            <img src="${loadEvent.target.result}" class="upload-preview" style="display:block;height:120px" />
            <span class="tag" style="position:absolute;left:0.5rem;bottom:0.5rem;background:rgba(15,23,42,0.78);color:#fff">${label}</span>
          </div>
        `;
        previewGrid.appendChild(card);
      };
      reader.readAsDataURL(file);
    });

    if (placeholder) {
      placeholder.style.display = 'none';
    }
  }

  async function generateWithAI() {
    const titleInput = document.querySelector('input[name="title"]');
    const descriptionInput = document.querySelector('textarea[name="description"]');
    const categorySelect = document.getElementById('categorySelect');
    const button = document.getElementById('aiGenerateBtn');
    const suggestionBox = document.getElementById('aiSuggestionBox');
    const suggestionText = document.getElementById('aiSuggestionText');

    const currentCategoryName = categories.find((category) => String(category.id) === categorySelect?.value)?.name || '';
    const title = titleInput?.value.trim() || '';
    const description = descriptionInput?.value.trim() || '';

    if (!title && !description) {
      Toast.show('Add at least a title or draft description first.', 'warning');
      return;
    }

    button.disabled = true;
    button.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Generating...';
    suggestionBox?.classList.add('hidden');

    try {
      const result = await API.ai.generateListing({
        title,
        description,
        category: currentCategoryName,
      });

      if (titleInput && result.title) titleInput.value = result.title;
      if (descriptionInput && result.description) descriptionInput.value = result.description;

      if (categorySelect && result.category_name) {
        const match = categories.find((category) => category.name === result.category_name);
        if (match) categorySelect.value = String(match.id);
      }

      if (suggestionBox && suggestionText) {
        suggestionText.textContent = result.confidence_note
          ? `Suggested category: ${result.category_name || 'No change'}. ${result.confidence_note}`
          : `Suggested category: ${result.category_name || 'No change'}.`;
        suggestionBox.classList.remove('hidden');
      }

      Toast.show('Listing draft refreshed with AI.', 'success');
    } catch (err) {
      Toast.show(err.message || 'AI generation failed', 'error');
    } finally {
      button.disabled = false;
      button.innerHTML = '<i class="fas fa-robot"></i> Generate with AI';
    }
  }

  async function submit(event) {
    event.preventDefault();
    const form = document.getElementById('auctionForm');
    const errEl = document.getElementById('formError');
    const errMsg = document.getElementById('formErrorMsg');
    const btn = document.getElementById('submitBtn');

    errEl.classList.add('hidden');
    btn.disabled = true;
    btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Saving...';

    const formData = new FormData(form);

    try {
      let response;
      if (editId) {
        response = await API.auctions.update(editId, formData);
        Toast.show('Auction updated successfully!', 'success');
        App.navigate('auction', { id: editId });
      } else {
        response = await API.auctions.create(formData);
        Toast.show("Auction created! It's now live.", 'success');
        App.navigate('auction', { id: response.auction.id });
      }
    } catch (err) {
      errMsg.textContent = err.message || 'Failed to save auction';
      errEl.classList.remove('hidden');
    } finally {
      btn.disabled = false;
      btn.innerHTML = `<i class="fas fa-${editId ? 'save' : 'gavel'}"></i> ${editId ? 'Save Changes' : 'Create Auction'}`;
    }
  }

  function renderExistingPreviews(auction) {
    const images = Array.isArray(auction?.images) && auction.images.length
      ? auction.images
      : (auction?.image ? [auction.image] : []);

    return images.map((image, index) => `
      <div style="position:relative;border-radius:12px;overflow:hidden;border:1px solid var(--border-color);background:var(--bg-card)">
        <img src="/uploads/${image}" class="upload-preview" style="display:block;height:120px" />
        <span class="tag" style="position:absolute;left:0.5rem;bottom:0.5rem;background:rgba(15,23,42,0.78);color:#fff">${index === 0 ? 'Primary' : `Photo ${index + 1}`}</span>
      </div>
    `).join('');
  }

  return { render, previewImage, generateWithAI, submit };
})();
