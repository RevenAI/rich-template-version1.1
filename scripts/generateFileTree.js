/**
 * @file generateFileTree.js
 * @description Script to generate a visual tree structure of your Node.js project.
 * The output is written to a Markdown file (`tree.md` by default).
 *
 * @example
 * // Run directly with Node:
 * node scripts/generateFileTree.js
 *
 * // After running, check `tree.md` in the project root for the output.
 */

import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

/**
 * Directories and files to ignore when generating the tree.
 */
const IGNORED = ["node_modules", ".git", ".next", "dist", "build", "coverage"];

/**
 * Relative path to the output file where the tree will be saved.
 */
const OUTPUT_FILE = "../tree.md";

let treeOutput = "";

/**
 * Recursively generates a tree structure of the given directory.
 *
 * @param {string} dir - The directory path to scan.
 * @param {string} [prefix=""] - The prefix string used for tree formatting.
 */
function generateTree(dir, prefix = "") {
  let files = fs.readdirSync(dir);

  // Filter ignored folders
  files = files.filter(f => !IGNORED.includes(f));

  const lastIndex = files.length - 1;

  files.forEach((file, index) => {
    const filePath = path.join(dir, file);
    const stats = fs.statSync(filePath);
    const isLast = index === lastIndex;

    const connector = isLast ? "└── " : "├── ";
    treeOutput += prefix + connector + file + "\n";

    if (stats.isDirectory()) {
      const newPrefix = prefix + (isLast ? "    " : "│   ");
      generateTree(filePath, newPrefix);
    }
  });
}

// Generate tree from the current working directory
generateTree(process.cwd());

// Wrap the tree inside Markdown with heading and code block
const markdownContent = `# 📂 Project File Structure

Below is the auto-generated structure of the project structure:

\`\`\`
${treeOutput.trim()}
\`\`\`

> Generated automatically by \`scripts/generateFileTree.js\`
`;

fs.writeFileSync(path.join(__dirname, OUTPUT_FILE), markdownContent, "utf-8");
console.log(`✅ File tree written to ${OUTPUT_FILE}`);
