const express = require('express');
const router = express.Router();
const db = require('../db');
const { authenticate } = require('../middleware/auth');

const maskKey = (key) => {
  if (!key) return null;
  if (key.length <= 8) return '****';
  return key.substring(0, 4) + '****' + key.substring(key.length - 4);
};

// GET /api/api-keys
router.get('/', authenticate, async (req, res) => {
  try {
    const result = await db.query(
      'SELECT * FROM api_keys WHERE user_id = $1',
      [req.user.id]
    );

    if (result.rows.length === 0) {
      return res.json({ api_keys: null });
    }

    const keys = result.rows[0];
    res.json({
      api_keys: {
        id: keys.id,
        meta_api_key: maskKey(keys.meta_api_key),
        openai_api_key: maskKey(keys.openai_api_key),
        claude_api_key: maskKey(keys.claude_api_key),
        meta_ad_account_id: keys.meta_ad_account_id,
        updated_at: keys.updated_at,
      }
    });
  } catch (error) {
    console.error('Get API keys error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// POST /api/api-keys
router.post('/', authenticate, async (req, res) => {
  const { meta_api_key, openai_api_key, claude_api_key, meta_ad_account_id } = req.body;

  try {
    const existing = await db.query('SELECT id FROM api_keys WHERE user_id = $1', [req.user.id]);

    if (existing.rows.length > 0) {
      // Update existing keys (only update provided fields)
      const updates = {};
      if (meta_api_key !== undefined) updates.meta_api_key = meta_api_key;
      if (openai_api_key !== undefined) updates.openai_api_key = openai_api_key;
      if (claude_api_key !== undefined) updates.claude_api_key = claude_api_key;
      if (meta_ad_account_id !== undefined) updates.meta_ad_account_id = meta_ad_account_id;

      const setClause = Object.keys(updates)
        .map((key, i) => `${key} = $${i + 2}`)
        .join(', ');
      const values = [req.user.id, ...Object.values(updates)];

      await db.query(
        `UPDATE api_keys SET ${setClause}, updated_at = NOW() WHERE user_id = $1`,
        values
      );
    } else {
      await db.query(
        `INSERT INTO api_keys (user_id, meta_api_key, openai_api_key, claude_api_key, meta_ad_account_id)
         VALUES ($1, $2, $3, $4, $5)`,
        [req.user.id, meta_api_key || null, openai_api_key || null, claude_api_key || null, meta_ad_account_id || null]
      );
    }

    res.json({ message: 'API keys saved successfully' });
  } catch (error) {
    console.error('Save API keys error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// DELETE /api/api-keys/:type
router.delete('/:type', authenticate, async (req, res) => {
  const validTypes = ['meta_api_key', 'openai_api_key', 'claude_api_key', 'meta_ad_account_id'];
  const { type } = req.params;

  if (!validTypes.includes(type)) {
    return res.status(400).json({ error: 'Invalid key type' });
  }

  try {
    await db.query(
      `UPDATE api_keys SET ${type} = NULL, updated_at = NOW() WHERE user_id = $1`,
      [req.user.id]
    );
    res.json({ message: `${type} deleted successfully` });
  } catch (error) {
    console.error('Delete API key error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

module.exports = router;
