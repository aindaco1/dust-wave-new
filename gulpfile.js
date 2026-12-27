// Core
const { src, dest, watch, series, parallel } = require('gulp');
const gulp = require('gulp');
const { mkdir, rm } = require('node:fs/promises');

// Utilities
const cleanCSS = require('gulp-clean-css');
const sass = require('gulp-dart-sass');
const rename = require('gulp-rename');

const purgecss = require('gulp-purgecss');
const htmlmin = require('gulp-html-minifier-terser');
const htmlreplace = require('gulp-html-replace');
const { version: assetVersion } = require('./src/_data/assets.js');

// Load (and gently normalize) config
const cfg = require('./gulpconfig.json');
const paths = cfg.paths || {};

// Directories
const DIR = {
  src: 'src',
  dev: 'dev',   // local output served by BrowserSync
  dist: 'docs', // production output (GitHub Pages)
  node: paths.node || './node_modules'
};

// ============ Clean tasks ============
function cleanDev() {
  return resetDirectory(DIR.dev);
}
function cleanDist() {
  return resetDirectory(DIR.dist);
}
async function resetDirectory(directory) {
  await rm(directory, { recursive: true, force: true });
  await mkdir(directory, { recursive: true });
}

// ============ Dev asset tasks ============

function copyPeaks() {
  // copies src/peaks/**/* to dev/peaks
  return src(`${DIR.src}/peaks/**/*.*`, { allowEmpty: true })
    .pipe(dest(`${DIR.dev}/peaks`));
}

function copyJs() {
  return src([
    `${DIR.src}/js/**/*.*`,
    `!${DIR.src}/js/package.json`
  ]).pipe(dest(`${DIR.dev}/js`));
}
async function buildContentModules() {
  await require('esbuild').build({
    entryPoints: ['workers/community/src/content-name.js','workers/community/src/content-media.js','workers/community/src/content-credits.js','workers/community/src/content-awards.js'],
    outdir: `${DIR.dev}/js/community`,
    bundle: true,
    format: 'esm',
    minify: true
  });
}
function copyAudioPlayerVendor() {
  return src(`${DIR.node}/wavesurfer.js/dist/wavesurfer.min.js`)
    .pipe(dest(`${DIR.dev}/js/vendor`));
}
function copyThirdPartyNotices() {
  return src('THIRD_PARTY_NOTICES.md').pipe(dest(DIR.dev));
}
function copyPlatformModules() {
  return src([
    'shared/dust-wave-platform/packages/form-core/src/contract.js',
    'shared/dust-wave-platform/packages/worker-core/src/{date-time,timezones}.js'
  ], { base: '.' }).pipe(dest(DIR.dev));
}
function copySharedAdminShell() {
  return src(
    'shared/dust-wave-platform/packages/admin-shell/src/**/*.js',
    { base: 'shared/dust-wave-platform/packages/admin-shell/src' }
  ).pipe(dest(`${DIR.dev}/js/dust-wave-admin-shell`));
}
function copyImg() {
  return src(`${DIR.src}/img/**/*.*`, { encoding: false }).pipe(dest(`${DIR.dev}/img`));
}
function copyPdf() {
  return src(`${DIR.src}/pdf/**/*.*`, { allowEmpty: true, encoding: false }).pipe(dest(`${DIR.dev}/pdf`));
}
gulp.task(
  'dist-assets',
  parallel(
    copyPeaks,
    copyJs,
    buildContentModules,
    copyAudioPlayerVendor,
    copyThirdPartyNotices,
    copySharedAdminShell,
    copyPlatformModules,
    copyImg,
    copyPdf
  )
); // keep task name for scripts

// Sass → CSS
// NOTE: Deprecation warnings are silenced because they come from Bootstrap 5's SCSS,
// which still uses legacy @import syntax and old color functions. These will be
// resolved when Bootstrap 6 is released (migrates to @use/@forward). Our custom
// theme files (src/scss/themes/) don't use any deprecated syntax.
// See: https://sass-lang.com/documentation/breaking-changes/import/
gulp.task('sass', function sassTask() {
  return src(`${DIR.src}/scss/*.scss`)
    .pipe(sass({
      silenceDeprecations: ['legacy-js-api', 'import', 'global-builtin', 'color-functions', 'abs-percent']
    }).on('error', sass.logError))
    .pipe(dest(`${DIR.dev}/css`));
});

// Minify + inject CSS
gulp.task('minify-css', function minifyCssTask() {
  return src(`${DIR.dev}/css/*.css`)
    .pipe(cleanCSS({ compatibility: 'ie8' }))
    .pipe(rename({ suffix: '.min' }))
    .pipe(dest(`${DIR.dev}/css`));
});

// ============ Production tasks ============
gulp.task('copy-CNAME', function copyCNAME() {
  return src(['./CNAME', './_headers'], { allowEmpty: true }).pipe(dest(`${DIR.dist}/`));
});

gulp.task('prod-copy', function prodCopy(done) {
  // Copy everything from dev → docs, excluding substack-export (dev-only)
  src([`${DIR.dev}/**/**.*`, `!${DIR.dev}/substack-export/**`], { encoding: false })
    .pipe(dest(`${DIR.dist}/`));
  done();
});

// Minify HTML in docs
gulp.task('minify-html', function minHtml() {
  return src(`${DIR.dist}/**/*.html`)
    .pipe(htmlmin({
      collapseWhitespace: false,
      removeComments: true,
      // Keep the minifier defaults and Cloudflare's per-link email exclusions.
      ignoreCustomComments: [/^!/, /^\s*#/, /^\/?email_off$/]
    }))
    .pipe(dest(`${DIR.dist}`));
});

// Replace CSS reference in docs HTML
gulp.task('inject-min-css', function injectCss(done) {
  src(`${DIR.dist}/**/*.html`)
    .pipe(
      htmlreplace({
        css: `/css/theme.min.css?v=${assetVersion}`
      })
    )
    .pipe(dest(`${DIR.dist}`));
  done();
});

// Purge unused CSS in production bundle
gulp.task('purgecss', function purgeCssTask() {
  return src([
    `${DIR.dist}/css/theme.min.css`,
    `${DIR.dist}/css/podcast-public.min.css`,
    `${DIR.dist}/css/podcast-member.min.css`,
    `${DIR.dist}/css/podcast-admin.min.css`,
    `${DIR.dist}/css/community.min.css`,
    `${DIR.dist}/css/community-admin.min.css`
  ])
    .pipe(
      purgecss({
        // Account/admin cards and states are created by the checked-in modules
        // after authentication, so their selectors must participate in the
        // production extraction pass as well as static Eleventy output.
        content: [
          `${DIR.dist}/**/*.html`,
          `${DIR.dist}/js/**/*.js`,
          `${DIR.src}/news/podcasts/**/*.njk`,
          'workers/community/src/render.js'
        ],
        safelist: [
          'collapsed',
          'collapse',
          'active',
          'show',
          'collapsing',
          /^podcast-clips__/
        ]
      })
    )
    .pipe(dest(`${DIR.dist}/css`));
});

// NOTE: Image optimization is handled by webp.mjs (Sharp)
// The old gulp-smushit task was removed as it used a deprecated Yahoo API

// ============ Vendor assets ============
gulp.task('copy-assets', function vendorAssets(done) {
  // JS (Bootstrap dist)
  src(`${DIR.node}/bootstrap/dist/js/**/*.*`).pipe(dest(`${DIR.dev}/js`));

  // Bootstrap SCSS sources for local customization
  src(`${DIR.node}/bootstrap/scss/**/*.scss`).pipe(dest(`${DIR.dev}/scss/assets/bootstrap`));

  copyAudioPlayerVendor();

  done();
});

// ============ Asset watcher (Eleventy owns the dev server) ============
gulp.task('watch-assets', function watchAssetsTask(done) {
  watch(`${DIR.src}/scss/**/*.scss`, series('sass', 'minify-css'));
  watch(`${DIR.src}/js/**/*.*`, copyJs);
  watch('workers/community/src/content-{name,media,credits}.js', buildContentModules);
  watch(
    'shared/dust-wave-platform/packages/admin-shell/src/**/*.js',
    copySharedAdminShell
  );
  watch(`${DIR.src}/img/**/*.*`, copyImg);
  watch(`${DIR.src}/peaks/**/*.*`, copyPeaks);

  done();
});

// ============ Clean convenience ============
gulp.task('clean', cleanDev);
gulp.task('clean-dist', cleanDist);

// ============ Notes ============
// - Run `npm run watch`; Eleventy serves dev/ while Gulp rebuilds source assets.
