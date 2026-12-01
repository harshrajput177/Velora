/**
 * Velora Structured Console Logger
 */
const chalk = {
  blue: (t) => `\x1b[34m${t}\x1b[0m`,
  green: (t) => `\x1b[32m${t}\x1b[0m`,
  yellow: (t) => `\x1b[33m${t}\x1b[0m`,
  red: (t) => `\x1b[31m${t}\x1b[0m`,
  gray: (t) => `\x1b[90m${t}\x1b[0m`,
  bold: (t) => `\x1b[1m${t}\x1b[0m`
};

const timestamp = () => new Date().toISOString();

const logger = {
  info: (msg, ...args) => {
    console.log(`${chalk.gray(`[${timestamp()}]`)} ${chalk.blue("[INFO]")} ${msg}`, ...args);
  },
  success: (msg, ...args) => {
    console.log(`${chalk.gray(`[${timestamp()}]`)} ${chalk.green("[SUCCESS]")} ${msg}`, ...args);
  },
  warn: (msg, ...args) => {
    console.warn(`${chalk.gray(`[${timestamp()}]`)} ${chalk.yellow("[WARN]")} ${msg}`, ...args);
  },
  error: (msg, ...args) => {
    console.error(`${chalk.gray(`[${timestamp()}]`)} ${chalk.red("[ERROR]")} ${msg}`, ...args);
  }
};

module.exports = logger;
