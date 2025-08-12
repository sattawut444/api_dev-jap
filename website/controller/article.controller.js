const pool = require("../../database/index");

const convertString = (value) => {
    if (typeof value !== "string") return value;
    const backofficePath = process.env.API_WEB_ORIGIN === "https://api.japanallpass.com" ? "https://backoffice.japanallpass.com" : "https://backofficedev.japanallpass.com";
    const imageBackOffice = process.env.API_WEB_ORIGIN === "https://api.japanallpass.com" ? "https://api.japanallpass.com/images2" : "https://apidev.japanallpass.com/images";
    if (!backofficePath || !value.includes(backofficePath)) return value;
    const regex = new RegExp(backofficePath, "g");
    const updatedValue = value.replace(regex, imageBackOffice);
    return updatedValue;
};

const articleController = {
    index: async (req, res) => {
        try {
            const [rows] = await pool.query(`
            SELECT * FROM article_website_index_sections ORDER BY section_no ASC
        `)
            for (const item of rows) {
                item.title = (item.tag).replace("#", "")
                let articleIds = [];
                articleIds = JSON.parse(item.articles);
                if (typeof articleIds === 'string') {
                    articleIds = JSON.parse(articleIds);
                }
                articleIds = articleIds.map(id => parseInt(id));

                const articles = [];
                for (const item2 of articleIds) {
                    const [rows] = await pool.query(`
                    SELECT articles.article_id, articles.title, articles.slug, articles.detail, articles.cover_image, articles.source_url, users.id AS user_admin_id, users.firstname, users.lastname, users.profile_image, articles.created_at FROM articles
                    JOIN users ON
                        users.id = articles.created_by
                    WHERE articles.article_id = ? AND articles.status = 1
                `, [item2]);
                    if (rows.length > 0) {
                        articles.push(rows[0]);
                    }
                }
                item.articles = articles;
            }

            res.json({ data: rows })
        }
        catch (error) {
            console.error("error :", error);
            res.status(500).json({ message: error })
        }
    },
    article_specific_tag: async (req, res) => {
        try {
            const page = parseInt(req.query.page) || null;
            const limit = parseInt(req.query.limit) || null;
            const offset = (page - 1) * limit;
            const { tag } = req.query;

            const [rows_count] = await pool.query(`
                SELECT COUNT(DISTINCT article_tags.article_id) AS count
                FROM article_tags 
                JOIN articles 
                ON articles.article_id = article_tags.article_id 
                WHERE article_tags.tag = ? 
                AND articles.status = ?
                ORDER BY articles.created_at DESC
            `, [tag, 1]);
            const count = rows_count[0].count;

            let rows = [];
            if (page && limit) {
                [rows] = await pool.query(`
                    SELECT DISTINCT article_tags.article_id 
                    FROM article_tags 
                    JOIN articles 
                    ON articles.article_id = article_tags.article_id 
                    WHERE article_tags.tag = ? 
                    AND articles.status = ?
                    ORDER BY articles.created_at DESC
                    LIMIT ? OFFSET ?
                    `,
                    [tag, 1, limit, offset]);
            } else {
                [rows] = await pool.query(`
                    SELECT DISTINCT article_tags.article_id 
                    FROM article_tags 
                    JOIN articles 
                    ON articles.article_id = article_tags.article_id 
                    WHERE article_tags.tag = ? 
                    AND articles.status = ?
                    ORDER BY articles.created_at DESC
                    `,
                    [tag, 1]);
            }
            const articles = [];
            for (const item of rows) {
                const [article] = await pool.query(`
                    SELECT articles.article_id, articles.title, articles.slug, articles.detail, articles.cover_image, articles.source_url, users.id AS user_admin_id, users.firstname, users.lastname, users.profile_image, articles.created_at FROM articles
                    JOIN users ON
                        users.id = articles.created_by
                    WHERE articles.article_id = ? AND articles.status = 1
                `, [parseInt(item.article_id)])
                if (article.length > 0) {
                    articles.push(article[0]);
                }
            }

            res.json({
                data: {
                    articles: articles,
                    count: count
                }
            });
        } catch (error) {
            console.error("error:", error);
            res.status(500).json({ message: "Error fetching articles" });
        }
    },
    article_single_detail: async (req, res) => {
        try {
            let { slug } = req.params;
            slug = decodeURIComponent(slug);

            const [articles] = await pool.query(`SELECT articles.*, users.id AS user_admin_id, users.firstname, users.lastname, users.profile_image FROM articles 
                JOIN users ON
                        users.id = articles.created_by
                WHERE articles.slug = ? AND articles.status = 1`,
                [slug]);

            for (const item of articles) {
                const [article_contents] = await pool.query(`SELECT * FROM article_contents WHERE article_id = ?`, [item.article_id]);
                const [article_tags] = await pool.query(`SELECT * FROM article_tags WHERE article_id = ?`, [item.article_id]);
                const [recommended_articles] = await pool.query(`SELECT * FROM article_links WHERE article_id = ? AND type = 'recommended'`, [item.article_id]);
                const [related_articles] = await pool.query(`SELECT * FROM article_links WHERE article_id = ? AND type = 'related'`, [item.article_id]);
                item.detail = convertString(item.detail);

                for (const item of article_contents) {
                    item.detail = convertString(item.detail);
                }

                for (const item of recommended_articles) {
                    let articleIds = [];
                    articleIds = JSON.parse(item.related_article_ids).flat();

                    const articles = [];
                    for (const item2 of articleIds) {
                        const [rows] = await pool.query(`
                        SELECT articles.article_id, articles.title, articles.slug, articles.detail, articles.cover_image, articles.source_url, users.id AS user_admin_id, users.firstname, users.lastname, users.profile_image, articles.created_at FROM articles
                        JOIN users ON
                            users.id = articles.created_by
                        WHERE articles.article_id = ? AND articles.status = 1
                    `, [item2]);
                        if (rows.length > 0) {
                            articles.push(rows[0]);
                        }
                    }
                    item.articles = articles;
                }
                for (const item of related_articles) {
                    let articleIds = [];
                    articleIds = JSON.parse(item.related_article_ids).flat();

                    const articles = [];
                    for (const item2 of articleIds) {
                        const [rows] = await pool.query(`
                        SELECT articles.article_id, articles.title, articles.slug, articles.detail, articles.cover_image, articles.source_url, users.id AS user_admin_id, users.firstname, users.lastname, users.profile_image, articles.created_at FROM articles
                        JOIN users ON
                            users.id = articles.created_by
                        WHERE articles.article_id = ? AND articles.status = 1
                    `, [item2]);
                        if (rows.length > 0) {
                            articles.push(rows[0]);
                        }
                    }
                    item.articles = articles;
                }

                item.article_contents = article_contents;
                item.recommended_articles = recommended_articles;
                item.related_articles = related_articles;
                item.article_tags = article_tags.map(object => object.tag.replace("#", ""));

                // Get user's IP address from the request
                const ipAddress = req.ip || req.connection.remoteAddress;

                // Check if the user has already viewed this article in the last 10 minutes
                const [recentView] = await pool.query(`
                SELECT * FROM article_views WHERE article_id = ? AND ip_address = ? AND view_time > NOW() - INTERVAL 10 MINUTE
            `, [item.article_id, ipAddress]);

                if (recentView.length === 0) {
                    // Update view count and record the view time for this IP
                    await pool.query(`UPDATE articles SET view = ? WHERE article_id = ?`, [parseInt(item.view) + 1, item.article_id]);

                    // Insert a record for this IP address viewing the article
                    await pool.query(`
                    INSERT INTO article_views (article_id, ip_address, view_time) 
                    VALUES (?, ?, NOW())`, [item.article_id, ipAddress]);
                }
            }

            res.json({
                data: articles
            })

        } catch (error) {
            console.error("error:", error);
            res.status(500).json({ message: "Error fetching articles" });
        }
    },
    articleOfWriter: async (req, res) => {
        try {
            const page = parseInt(req.query.page) || null;
            const limit = parseInt(req.query.limit) || null;
            const offset = (page - 1) * limit;
            const { id } = req.query;

            const [user] = await pool.query(`
                SELECT 
                users.firstname, 
                users.lastname, 
                users.profile_image, 
                users.bio, 
                users.facebook_name, 
                users.facebook_link, 
                users.x_name, 
                users.x_link, 
                users.youtube_name, 
                users.youtube_link, 
                users.instagram_name, 
                users.instagram_link, 
                users.line_name, 
                users.line_link, 
                users.tiktok_name, 
                users.tiktok_link
                FROM users WHERE id = ?
            `, [parseInt(id)])

            const [rows_count] = await pool.query(`
                SELECT COUNT(*) AS count FROM articles
                JOIN users ON
                    users.id = articles.created_by
                WHERE articles.created_by = ? AND articles.status = 1
            `, [parseInt(id)])
            const count = rows_count[0].count;

            let articles = [];
            if (page && limit) {
                [articles] = await pool.query(`
                SELECT articles.article_id, articles.title, articles.slug, articles.detail, articles.cover_image, articles.source_url, users.id AS user_admin_id, users.firstname, users.lastname, users.profile_image, articles.created_at FROM articles
                JOIN users ON
                    users.id = articles.created_by
                WHERE articles.created_by = ? AND articles.status = 1
                LIMIT ? OFFSET ?
                `, [parseInt(id), limit, offset])
            } else {
                [articles] = await pool.query(`
                SELECT articles.article_id, articles.title, articles.slug, articles.detail, articles.cover_image, articles.source_url, users.id AS user_admin_id, users.firstname, users.lastname, users.profile_image, articles.created_at FROM articles
                JOIN users ON
                    users.id = articles.created_by
                WHERE articles.created_by = ? AND articles.status = 1
                `, [parseInt(id)])
            }

            if (user && user.length === 0) {
                return res.status(404).json({ message: 'User not found' })
            }

            res.json({
                data: {
                    user: user,
                    articles: articles,
                    count: count,
                }
            })

        } catch (error) {
            console.error("error:", error);
            res.status(500).json({ message: "Error fetching articles" });
        }
    },
    preview: async (req, res) => {
        try {
            let { slug } = req.params;
            slug = decodeURIComponent(slug);

            const [articles] = await pool.query(`SELECT articles.*, users.id AS user_admin_id, users.firstname, users.lastname, users.profile_image FROM articles 
                JOIN users ON
                        users.id = articles.created_by
                WHERE articles.slug = ?`,
                [slug]);

            for (const item of articles) {
                const [article_contents] = await pool.query(`SELECT * FROM article_contents WHERE article_id = ?`, [item.article_id]);
                const [article_tags] = await pool.query(`SELECT * FROM article_tags WHERE article_id = ?`, [item.article_id]);
                const [recommended_articles] = await pool.query(`SELECT * FROM article_links WHERE article_id = ? AND type = 'recommended'`, [item.article_id]);
                const [related_articles] = await pool.query(`SELECT * FROM article_links WHERE article_id = ? AND type = 'related'`, [item.article_id]);

                for (const item of recommended_articles) {
                    let articleIds = [];
                    articleIds = JSON.parse(item.related_article_ids).flat();

                    const articles = [];
                    for (const item2 of articleIds) {
                        const [rows] = await pool.query(`
                        SELECT articles.article_id, articles.title, articles.slug, articles.detail, articles.cover_image, articles.source_url, users.id AS user_admin_id, users.firstname, users.lastname, users.profile_image, articles.created_at FROM articles
                        JOIN users ON
                            users.id = articles.created_by
                        WHERE articles.article_id = ? AND articles.status = 1
                    `, [item2]);
                        if (rows.length > 0) {
                            articles.push(rows[0]);
                        }
                    }
                    item.articles = articles;
                }
                for (const item of related_articles) {
                    let articleIds = [];
                    articleIds = JSON.parse(item.related_article_ids).flat();

                    const articles = [];
                    for (const item2 of articleIds) {
                        const [rows] = await pool.query(`
                        SELECT articles.article_id, articles.title, articles.slug, articles.detail, articles.cover_image, articles.source_url, users.id AS user_admin_id, users.firstname, users.lastname, users.profile_image, articles.created_at FROM articles
                        JOIN users ON
                            users.id = articles.created_by
                        WHERE articles.article_id = ? AND articles.status = 1
                    `, [item2]);
                        if (rows.length > 0) {
                            articles.push(rows[0]);
                        }
                    }
                    item.articles = articles;
                }

                item.article_contents = article_contents;
                item.recommended_articles = recommended_articles;
                item.related_articles = related_articles;
                item.article_tags = article_tags.map(object => object.tag.replace("#", ""));

                //Update view none-checking ip
                await pool.query(`UPDATE articles SET view = ? WHERE article_id = ?`, [parseInt(item.view) + 1, item.article_id]);
            }

            res.json({
                data: articles
            })

        } catch (error) {
            console.error("error:", error);
            res.status(500).json({ message: "Error fetching articles" });
        }
    },

}


module.exports = articleController;