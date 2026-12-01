import { useEffect, useState } from 'react';
import { api, assetUrl } from '../api.js';

const SLOTS = ['top', 'bottom', 'dress', 'footwear', 'outerwear', 'accessory'];

export default function Wardrobe() {
  const [items, setItems] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [demo, setDemo] = useState(false);

  const load = () => api.wardrobe().then((d) => setItems(d.items)).catch((e) => setError(e.message));
  useEffect(() => { load(); }, []);

  const upload = async (e) => {
    const files = Array.from(e.target.files);
    if (!files.length) return;
    setBusy(true);
    setError('');
    try {
      for (const f of files) {
        const form = new FormData();
        form.append('image', f);
        const res = await api.addWardrobeItem(form);
        if (res.demo) setDemo(true);
      }
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
      e.target.value = '';
    }
  };

  const change = async (item, key, value) => {
    const { item: updated } = await api.updateWardrobeItem(item._id, { [key]: value });
    setItems(items.map((i) => (i._id === updated._id ? updated : i)));
  };

  const remove = async (item) => {
    await api.deleteWardrobeItem(item._id);
    setItems(items.filter((i) => i._id !== item._id));
  };

  return (
    <>
      <section className="card">
        <h1>Your E-Wardrobe</h1>
        <p className="muted">Add photos of clothes you own. AI tags each one; fix anything it gets wrong.</p>
        <label className="primary btn">
          {busy ? 'Analyzing...' : 'Add clothing photos'}
          <input type="file" accept="image/*" multiple hidden onChange={upload} disabled={busy} />
        </label>
        {demo && <p className="notice">Demo mode: items are tagged with placeholder values until an AI key is set. Edit them below.</p>}
        {error && <p className="error">{error}</p>}
      </section>

      <div className="wardrobe-grid">
        {items.map((item) => (
          <article className="card item" key={item._id}>
            <img src={assetUrl(item.imageUrl)} alt={item.category} />
            <select value={item.slot} onChange={(e) => change(item, 'slot', e.target.value)}>
              {SLOTS.map((s) => <option key={s}>{s}</option>)}
            </select>
            <input defaultValue={item.color} onBlur={(e) => e.target.value !== item.color && change(item, 'color', e.target.value)} placeholder="color" />
            <input defaultValue={item.category} onBlur={(e) => e.target.value !== item.category && change(item, 'category', e.target.value)} placeholder="category" />
            <button className="link danger" onClick={() => remove(item)}>Remove</button>
          </article>
        ))}
        {!items.length && <p className="muted">Nothing here yet. Add a few tops, bottoms and shoes to get personalised matches.</p>}
      </div>
    </>
  );
}
