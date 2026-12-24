// Visitor suggestions + your review panel. Load this AFTER the main script.
const SUPABASE_URL = 'https://supabase.com/dashboard/project/wwjutgwbzwgjkdashxod'; // e.g. https://abcd.supabase.co
const SUPABASE_KEY = 'sb_publishable_QDEYGRFBq0dk9gDcNCirMQ_ajsM5bwl'; // starts with sb_publishable_ (never the secret key)
(() => {
  const $ = id => document.getElementById(id); // shortcut to find an element
  const isAdmin = new URLSearchParams(location.search).has('admin'); // ?admin = your view
  let db = null; // the Supabase connection
  let editing = null; // id of the suggestion being edited
  document.head.insertAdjacentHTML('beforeend', `<style>
    body.public #addBtn { display: block !important; }
    body.public #addPanel[style*="display: block"] { display: block !important; }
    body.public #fOutput, body.public #copyBtn { display: none !important; }
    #reviewBtn { position: absolute; top: 10px; left: 200px; z-index: 1000; padding: 8px 12px; }
    #reviewPanel { display: none; position: absolute; top: 55px; left: 10px; z-index: 1001; width: 340px; max-height: 80vh; overflow-y: auto; background: white; padding: 10px; border-radius: 6px; box-shadow: 0 1px 5px rgba(0,0,0,.4); font-size: 13px; }
  </style>`); // styles for the new parts
  const clean = t => String(t ?? '').replace(/</g, '‹').replace(/>/g, '›').replace(/"/g, '”'); // makes visitor text harmless
  const link = u => { try { const x = new URL(u); return /^https?:$/.test(x.protocol) ? x.href : null; } catch (e) { return null; } }; // only real web links
  function safe(e) { // checks and cleans an entry that came from the database (returns null if unusable)
    const coverages = (e.coverages || []).filter(c => c.area && /Polygon$/.test(c.area.type) && !isNaN(parseDate(c.start, false)) && !isNaN(parseDate(c.end, true))) // keeps valid places only
      .map(c => ({ label: clean(c.label), start: String(c.start), end: String(c.end), area: c.area })); // cleaned copy
    if (!link(e.url) || !coverages.length) return null; // no link or no places
    return { id: e.id, title: clean(e.title), url: link(e.url), creator: clean(e.creator), sources_url: link(e.sources_url), coverages };
  }
  const redraw = () => { drawCoverages(selectedYear); showResults(); }; // refreshes the map and lists
  const addLive = (rowId, entry) => { const v = safe(entry); if (v) { v.id = 1000000 + rowId; allVideos.push(v); } }; // shows an accepted video

  async function loadApproved() { // adds accepted videos on top of videos.json
    while (!allVideos.length) await new Promise(r => setTimeout(r, 200)); // waits for videos.json
    const { data, error } = await db.from('approved_videos').select('id, entry');
    if (error) return console.warn(error); // the site still works without them
    data.forEach(r => addLive(r.id, r.entry)); redraw();
  }

  const clearForm = () => { ['fUrl', 'fTitle', 'fCreator', 'fSources', 'fLabel', 'fStart', 'fStartMonth', 'fStartDay', 'fEnd', 'fEndMonth', 'fEndDay'].forEach(i => $(i).value = ''); $('cancelBtn').click(); }; // empties and closes the form
  $('generateBtn').addEventListener('click', () => { $('fOutput').value = ''; }, true); // runs first: forgets old output
  $('generateBtn').addEventListener('click', async () => { // runs after the form's own checks
    if (!$('fOutput').value || (isAdmin && editing === null)) return; // checks failed, or you're just generating text
    const entry = JSON.parse($('fOutput').value); // the entry the form built
    if (!db) return alert('Submissions are unavailable right now.');
    $('generateBtn').disabled = true; // prevents double sending
    const { error } = editing !== null
      ? await db.from('submissions').update({ entry }).eq('id', editing) // your edit
      : await db.from('submissions').insert({ entry }); // a visitor's suggestion
    $('generateBtn').disabled = false;
    if (error) return alert('Could not send it: ' + error.message);
    alert(editing !== null ? 'Changes saved.' : 'Thanks! Your video is waiting for review.');
    const wasEditing = editing !== null; clearForm(); if (wasEditing) listPending();
  });
  $('cancelBtn').addEventListener('click', () => { editing = null; if (isAdmin) $('generateBtn').textContent = 'Generate entry'; });
  if (!isAdmin) { $('addBtn').textContent = '+ Suggest a video'; $('generateBtn').textContent = 'Submit for review'; }

  function editSubmission(row) { // opens a suggestion in the form
    const v = safe(row.entry); if (!v) return alert('This suggestion is broken; deny it.');
    clearForm(); editing = row.id;
    $('reviewPanel').style.display = 'none'; $('addPanel').style.display = 'block';
    $('fUrl').value = v.url; $('fTitle').value = v.title; $('fCreator').value = v.creator; $('fSources').value = v.sources_url || '';
    savedCoverages = JSON.parse(JSON.stringify(v.coverages)); refreshSaved(); // all places go in the list
    if (savedCoverages.length === 1) loadCoverage(0); else fitToSaved();
    $('generateBtn').textContent = 'Save changes';
  }

  async function listPending() { // your review list
    const panel = $('reviewPanel'); panel.style.display = 'block';
    const { data: s } = await db.auth.getSession();
    if (!s.session) { // not signed in yet
      panel.innerHTML = '<b>Sign in</b><br><input id="rEmail" type="email" placeholder="email"><br><input id="rPass" type="password" placeholder="password"><br><button id="rIn">Sign in</button> <button id="rClose">Close</button>';
      $('rClose').onclick = () => panel.style.display = 'none';
      $('rIn').onclick = async () => { const { error } = await db.auth.signInWithPassword({ email: $('rEmail').value, password: $('rPass').value }); if (error) alert(error.message); else listPending(); };
      return;
    }
    const { data, error } = await db.from('submissions').select('*').order('created_at');
    if (error) return alert(error.message);
    panel.textContent = data.length + ' waiting ';
    const button = (parent, text, fn) => { const b = document.createElement('button'); b.textContent = text; b.onclick = fn; parent.append(b, ' '); };
    button(panel, 'Close', () => panel.style.display = 'none');
    data.forEach(row => {
      const e = row.entry, box = document.createElement('div'); box.style.cssText = 'border-top:1px solid #ccc;padding:6px 0;white-space:pre-wrap;word-break:break-word';
      box.textContent = `${e.title} by ${e.creator}\n${e.url}\nSources: ${e.sources_url || 'none'}\n` + (e.coverages || []).map(c => `${c.label}: ${c.start} to ${c.end}`).join('\n') + '\n'; // plain text only
      button(box, 'Show on map', () => { const v = safe(e); if (!v) return; highlightLayer.clearLayers(); let b = null; v.coverages.forEach(c => { const g = L.geoJSON(c.area, { style: { color: '#ff8c00' }, interactive: false }).addTo(highlightLayer); b = b ? b.extend(g.getBounds()) : g.getBounds(); }); map.fitBounds(b); });
      if (link(e.url)) button(box, 'Open video', () => window.open(link(e.url), '_blank', 'noopener'));
      button(box, 'Edit', () => editSubmission(row));
      button(box, 'Accept', async () => {
        if (!safe(e)) return alert('This suggestion is broken; deny it.');
        const { data: added, error } = await db.from('approved_videos').insert({ entry: e }).select('id').single();
        if (error) return alert(error.message);
        await db.from('submissions').delete().eq('id', row.id); addLive(added.id, e); redraw(); listPending();
      });
      button(box, 'Deny', async () => { if (confirm('Delete this suggestion?')) { await db.from('submissions').delete().eq('id', row.id); listPending(); } });
      panel.append(box);
    });
  }

  const lib = document.createElement('script'); // loads the Supabase library
  lib.src = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2';
  lib.onload = () => {
    try { db = supabase.createClient(SUPABASE_URL, SUPABASE_KEY); } catch (e) { return console.warn('Set your Supabase URL and key in submissions.js', e); }
    if (isAdmin) { document.body.insertAdjacentHTML('beforeend', '<button id="reviewBtn">Review suggestions</button><div id="reviewPanel"></div>'); $('reviewBtn').onclick = listPending; }
    loadApproved();
  };
  document.body.appendChild(lib);
})();
