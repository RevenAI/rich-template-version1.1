A clear explanation of when to use `checkPermission` vs. `filterResponse` in the app CASL authorization flow:

### **When to Use `checkPermission`**
Use this middleware **before executing an action** to verify if the user is allowed to perform it.

**Typical Use Cases:**
1. **Before modifying data** (create, update, delete)
2. **Before accessing sensitive routes** (admin dashboards)
3. **When you need explicit permission denial** (403 response)

**Example Scenarios:**
```javascript
// 1. Protecting a delete endpoint
router.delete('/posts/:id',
  attachAbility(),
  checkPermission('delete', 'Post'), // Must have delete permission
  postController.deletePost
);

// 2. Protecting an admin action
router.post('/users/make-admin',
  attachAbility(),
  checkPermission('manage', 'User'), // Requires full management rights
  adminController.grantAdmin
);

// 3. With custom subject resolution
router.patch('/articles/:slug/comments/:id',
  attachAbility(),
  checkPermission('update', 'Comment', (req) => ({
    id: req.params.id,
    authorId: req.comment.authorId // Resolve from pre-loaded data
  })),
  commentController.updateComment
);
```

---

### **When to Use `filterResponse`**
Use this middleware **before sending data to the client** to automatically remove unauthorized content.

**Typical Use Cases:**
1. **Listing endpoints** (filtering arrays of items)
2. **Public-facing APIs** (partial data exposure)
3. **When you want silent filtering** (no 403 errors, just removes data)

**Example Scenarios:**
```javascript
// 1. Filtering a list of posts
router.get('/posts',
  attachAbility(),
  filterResponse('Post'), // Only returns posts user can read
  postController.listPosts
);

// 2. Filtering nested response data
router.get('/users/:id/profile',
  attachAbility(),
  filterResponse('Profile', 'user.profile'), // Filters profile data
  profileController.getProfile
);

// 3. Public API with mixed permissions
router.get('/products',
  attachAbility(),
  filterResponse('Product', 'data.products'), // Filters based on pricing tiers
  productController.listProducts
);
```

---

### **Key Differences**
| Feature               | `checkPermission`                     | `filterResponse`                     |
|-----------------------|---------------------------------------|--------------------------------------|
| **Purpose**           | Block unauthorized actions            | Hide unauthorized data               |
| **Response**          | 403 Forbidden if denied               | Silent removal of unauthorized items |
| **Best For**          | Mutations (POST/PUT/DELETE)           | Read operations (GET)                |
| **Performance**       | Faster (single check)                 | Slower (per-item checks)             |
| **Error Visibility**  | Explicit denial                       | Transparent filtering                |

---

### **When to Combine Both**
```javascript
// Secure API endpoint example
router.get('/user-dashboard',
  attachAbility(),
  checkPermission('access', 'Dashboard'), // First verify access rights
  filterResponse('Dashboard', 'data'),    // Then filter sensitive data
  dashboardController.getData
);
```

**Rule of Thumb:**
- Use `checkPermission` as a **gatekeeper** (should this action proceed?)
- Use `filterResponse` as a **data sanitizer** (what can this user see?)

### More Examples
const { attachAbility, checkPermission, filterResponse } = require('../middleware/ability');

router.get(
  '/students',
  attachAbility(),
  filterResponse('Student'), // Automatically filters response data
  studentController.getAllStudents
);

router.patch(
  '/students/:id/grades',
  attachAbility({ requireSchoolContext: true }),
  checkPermission('update', 'Student', (req) => ({
    id: req.params.id,
    school: req.schoolContext.id
  })),
  studentController.updateGrades
);
