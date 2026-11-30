
const db = require('../config/db');

const PLACEHOLDER_IMG = '/images/placeholder.jpg';

// ===================================
// COMMON PRODUCT SELECT QUERY
// ===================================
const PRODUCT_SELECT = `
  SELECT
    s.id,

    CONCAT_WS(
      ' ',
      s.product_name,
      NULLIF(s.brand_name, s.product_name),
      s.size
    ) AS name,

    CONCAT_WS(' · ', s.category, s.sub_category) AS description,

    ROUND(
      s.mrp * (1 - COALESCE(s.discount, 0) / 100),
      2
    ) AS price,

    s.mrp,

    COALESCE(s.discount, 0) AS discount,

    s.size,

    s.category AS category_name,

    s.sub_category AS sub_category_name,

    COALESCE(
      NULLIF(s.product_image, ''),
      '${PLACEHOLDER_IMG}'
    ) AS image_url,

    COALESCE(s.stock, 0) AS stock

  FROM tm_cosmetics_stocks s
`;

// ===================================
// STOCK STATUS
// ===================================
function withStockFlag(rows) {
  return rows.map(product => {
    const stock = Number(product.stock);

    return {
      ...product,
      stock,
      in_stock: stock > 0
    };
  });
}

// ===================================
// GET PRODUCTS FROM DATABASE
// ===================================
async function getProducts(options = {}) {
  const {
    category = '',
    subCategory = '',
    search = ''
  } = options;

  let sql = PRODUCT_SELECT + `
    WHERE s.mrp IS NOT NULL
  `;

  const params = [];

  // ---------------------------------
  // FILTER BY MAIN CATEGORY
  // ---------------------------------
  if (category) {
    sql += `
      AND LOWER(TRIM(s.category)) = LOWER(TRIM(?))
    `;

    params.push(category);
  }

  // ---------------------------------
  // FILTER BY SUBCATEGORY
  // ---------------------------------
  if (subCategory) {
    sql += `
      AND LOWER(TRIM(s.sub_category)) = LOWER(TRIM(?))
    `;

    params.push(subCategory);
  }

  // ---------------------------------
  // SEARCH PRODUCTS
  // ---------------------------------
  if (search) {
    sql += `
      AND (
        s.product_name LIKE ?
        OR s.brand_name LIKE ?
        OR s.category LIKE ?
        OR s.sub_category LIKE ?
      )
    `;

    const searchValue = `%${search}%`;

    params.push(
      searchValue,
      searchValue,
      searchValue,
      searchValue
    );
  }

  // ---------------------------------
  // SORT PRODUCTS
  // ---------------------------------
  sql += `
    ORDER BY
      (COALESCE(s.stock, 0) >= 1) DESC,
      s.id DESC
  `;

  const [rows] = await db.query(sql, params);

  return withStockFlag(rows);
}

// ===================================
// HOME PAGE
// ===================================
exports.home = async (req, res) => {
  try {
    const products = await getProducts();

    return res.render('home', {
      title: 'TM Cosmetic | Beauty, Naturally',
      products: products.slice(0, 8)
    });

  } catch (error) {
    console.error('Home page error:', error);

    return res.status(500).send(
      'Unable to load products.'
    );
  }
};

// ===================================
// ALL PRODUCTS PAGE
// ===================================
exports.products = async (req, res) => {
  try {
    // Read selected category
    const category = String(
      req.query.category || ''
    ).trim();

    // Read selected subcategory
    const subCategory = String(
      req.query.sub || ''
    ).trim();

    // Separate product search from category filtering
    const search = String(
      req.query.search || req.query.q || ''
    ).trim();

    // Fetch filtered products
    const products = await getProducts({
      category,
      subCategory,
      search
    });

    console.log('========== PRODUCT FILTER CHECK ==========');

    console.table(
      products.map(product => ({
        id: product.id,
        name: product.name,
        category: product.category_name,
        sub_category: product.sub_category_name,
        image_url: product.image_url,
        stock: product.stock,
        in_stock: product.in_stock
      }))
    );

    console.log('Selected category:', category);
    console.log('Selected subcategory:', subCategory);
    console.log('Search:', search);

    console.log('==========================================');

    return res.render('products', {
      title: 'Shop Beauty | TM Cosmetic',

      products,

      selectedCategory: category,
      selectedSubCategory: subCategory,
      search
    });

  } catch (error) {
    console.error('Products page error:', error);

    return res.status(500).send(
      'Unable to load products.'
    );
  }
};

// ===================================
// PRODUCT DETAILS PAGE
// ===================================
exports.productDetails = async (req, res) => {
  try {
    const sql = PRODUCT_SELECT + `
      WHERE s.id = ?
      AND s.mrp IS NOT NULL
      LIMIT 1
    `;

    const [rows] = await db.query(sql, [
      req.params.id
    ]);

    if (!rows.length) {
      return res.status(404).render('404', {
        title: 'Product not found'
      });
    }

    const product = withStockFlag(rows)[0];

    console.log('PRODUCT DETAILS:', {
      id: product.id,
      name: product.name,
      category: product.category_name,
      sub_category: product.sub_category_name,
      image_url: product.image_url,
      stock: product.stock,
      in_stock: product.in_stock
    });

    return res.render('product-details', {
      title: `${product.name} | TM Cosmetic`,
      product
    });

  } catch (error) {
    console.error('Product details error:', error);

    return res.status(500).send(
      'Unable to load product.'
    );
  }
};

// ===================================
// EXPORT PRODUCT SELECT QUERY
// ===================================
module.exports.PRODUCT_SELECT = PRODUCT_SELECT;
