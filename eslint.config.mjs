import securityRules from '@firebase/eslint-plugin-security-rules';

export default [
  {
    files: ['**/*.rules'],
    languageOptions: {
      parser: securityRules.parser,
    },
    plugins: {
      '@firebase/security-rules': securityRules,
    },
    rules: {
      ...securityRules.configs.recommended.rules,
    },
  },
];
