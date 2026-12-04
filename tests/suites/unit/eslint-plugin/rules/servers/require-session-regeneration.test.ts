import { buildRuleTester } from '#tests/setup/eslint/rule-tester.ts';
import { requireSessionRegeneration } from '#eslint-plugin/rules/servers/require-session-regeneration.ts';

buildRuleTester().run('require-session-regeneration', requireSessionRegeneration, {
    valid: [
        "import passport from 'passport';\napp.post('/login', passport.authenticate('local'), function (req, res) {\n  req.session.regenerate(() => res.redirect('/'));\n});",
        "import passport from 'passport';\nfunction addLogin(handler) {\n  app.post('/login', passport.authenticate('local'), handler);\n}",
    ],
    invalid: [
        {
            code: "const passport = require('passport');\napp.post('/login', passport.authenticate('local', { failureRedirect: '/login' }), function (req, res) {\n  res.redirect('/');\n});\napp.post('/api', passport.authenticate('bearer', { session: false }), function (req, res) {\n  res.json({});\n});",
            errors: [{ messageId: 'keptSession', line: 2 }],
        },
        {
            code: "import passport from 'passport';\nfunction mount(app, session = false) { app.post('/login', passport.authenticate('local', { session }), (req, res) => { res.redirect('/'); }); }",
            errors: [{ messageId: 'keptSession', line: 2 }],
        },
    ],
});
