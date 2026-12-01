const db = require("./db");

function getSessionId(req) {
  const cookies = req.headers.cookie || "";

  const match = cookies.match(/learningroom_session=([^;]+)/);

  return match ? decodeURIComponent(match[1]) : null;
}

async function getLoggedInUser(req) {
  const sessionId = getSessionId(req);

  if (!sessionId) {
    return null;
  }

  const result = await db.query(
    `
    SELECT c.id, c.name, c.email
    FROM sessions s
    JOIN customers c ON c.id = s.customer_id
    WHERE s.session_id = $1
    AND (s.expires_at IS NULL OR s.expires_at > NOW())
    LIMIT 1
    `,
    [sessionId]
  );

  return result.rows[0] || null;
}

module.exports = async (req, res) => {
  try {
    const user = await getLoggedInUser(req);

    if (!user) {
      return res.status(401).json({
        success: false,
        message: "Please login first"
      });
    }

    // =====================================================
    // GET - Load all notes for logged-in user
    // =====================================================
    if (req.method === "GET") {
      const result = await db.query(
        `
        SELECT
          n.id,
          n.title,
          n.created_at,
          n.updated_at,
          COUNT(p.id)::INTEGER AS page_count
        FROM user_notes n
        LEFT JOIN note_pages p
          ON p.note_id = n.id
          AND p.user_id = n.user_id
        WHERE n.user_id = $1
        GROUP BY
          n.id,
          n.title,
          n.created_at,
          n.updated_at
        ORDER BY n.updated_at DESC, n.id DESC
        `,
        [user.id]
      );

      return res.status(200).json({
        success: true,
        notes: result.rows
      });
    }

    // =====================================================
    // POST - Create new note
    // =====================================================
    if (req.method === "POST") {
      const { title } = req.body || {};

      if (!title || !title.trim()) {
        return res.status(400).json({
          success: false,
          message: "Note title is required"
        });
      }

      const cleanTitle = title.trim();

      if (cleanTitle.length > 255) {
        return res.status(400).json({
          success: false,
          message: "Note title must be 255 characters or less"
        });
      }

      const result = await db.query(
        `
        INSERT INTO user_notes
          (user_id, title)
        VALUES
          ($1, $2)
        RETURNING
          id,
          title,
          created_at,
          updated_at
        `,
        [user.id, cleanTitle]
      );

      return res.status(201).json({
        success: true,
        message: "Note created successfully",
        note: result.rows[0]
      });
    }

    return res.status(405).json({
      success: false,
      message: "Method not allowed"
    });

  } catch (error) {
    console.error("Notes API error:", error);

    return res.status(500).json({
      success: false,
      message: "Server error"
    });
  }
};