import type { ReviewReport } from '../types/index.js';
function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
}
export class ReportGenerator {
  generateMarkdownReport(report: ReviewReport): string {
    const lines = [
      '# Pull request review', '',
      report.pullRequest.owner + '/' + report.pullRequest.repo + ' #' + report.pullRequest.number, '',
      '| Metric | Value |', '| --- | --- |',
      ...Object.entries(report.summary).map(([k, v]) => '| ' + k + ' | ' + v + ' |'),
      '', 'Coverage values are static estimates. Repository tests were not executed.', '',
      '## Recommendations', '',
      ...report.recommendations.map(r => '- **' + r.priority + ' / ' + r.category + '**: ' + r.description + ' (' + r.files.join(', ') + ')')
    ];
    for (const f of report.fileReviews) {
      lines.push('', '## ' + f.file, '', '### Code quality', '',
        f.codeQuality.summary, '', 'Score: ' + f.codeQuality.overallScore + '/100', '',
        ...f.codeQuality.issues.map(i => '- Line ' + i.line + ' [' + i.severity + '/' + i.category + ']: ' + i.description + '\n  Fix: ' + i.suggestion),
        '', '### Test coverage (estimate)', '', f.testCoverage.summary,
        'Estimate: ' + f.testCoverage.coverageEstimate + '%. Test files: ' + (f.testCoverage.testFiles.join(', ') || 'none found'), '',
        ...f.testCoverage.untestedPaths.map(p => '- [' + p.priority + '] ' + p.location + ': ' + p.reasoning + '\n  Test: ' + p.suggestedTest),
        '', '### Refactoring', '', f.refactorings.summary, '',
        ...f.refactorings.suggestions.map(s => '- [' + s.impact + '/' + s.type + '] ' + s.location + ': ' + s.description +
          '\n\nBefore:\n\n    ' + s.before.replace(/\n/g, '\n    ') +
          '\n\nAfter:\n\n    ' + s.after.replace(/\n/g, '\n    ') + '\n\n' + s.benefits));
    }
    lines.push('', 'Generated: ' + report.metadata.analyzedAt + ' | Duration: ' + report.metadata.duration + 'ms', '');
    return lines.join('\n');
  }
  generateHTMLReport(report: ReviewReport): string {
    const e = escapeHtml;
    const paragraph = (value: string) => '<p>' + e(value) + '</p>';
    const code = (value: string) => '<pre><code>' + e(value) + '</code></pre>';
    const target = report.pullRequest.owner + '/' + report.pullRequest.repo + ' #' + report.pullRequest.number;
    const metrics = Object.entries(report.summary).map(([label, value]) =>
      '<tr><th scope="row">' + e(label) + '</th><td>' + value + '</td></tr>').join('');
    const recommendations = report.recommendations.map(r =>
      '<li><strong>' + e(r.priority + ' / ' + r.category) + '</strong>' + paragraph(r.description) +
      '<small>' + e(r.files.join(', ')) + '</small></li>').join('');
    const files = report.fileReviews.map(f => {
      const quality = f.codeQuality.issues.map(i => '<li><strong>Line ' + i.line + ' · ' +
        e(i.severity + ' / ' + i.category) + '</strong>' + paragraph(i.description) +
        '<h4>Suggested fix</h4>' + code(i.suggestion) + '</li>').join('');
      const gaps = f.testCoverage.untestedPaths.map(p => '<li><strong>' + e(p.priority + ' / ' + p.type) +
        '</strong><h4>' + e(p.location) + '</h4>' + paragraph(p.reasoning) +
        '<h4>Suggested test</h4>' + code(p.suggestedTest) + '</li>').join('');
      const refactorings = f.refactorings.suggestions.map(s => '<li><strong>' + e(s.impact + ' impact / ' + s.type) +
        '</strong><h4>' + e(s.location) + '</h4>' + paragraph(s.description) +
        '<div class="comparison"><div><h4>Before</h4>' + code(s.before) + '</div><div><h4>After</h4>' +
        code(s.after) + '</div></div>' + paragraph(s.benefits) + '</li>').join('');
      return '<section><h2>' + e(f.file) + '</h2><h3>Code quality · ' + f.codeQuality.overallScore + '/100</h3>' +
        paragraph(f.codeQuality.summary) + '<ol>' + (quality || '<li>No substantiated issues found.</li>') + '</ol>' +
        '<h3>Test coverage · ' + f.testCoverage.coverageEstimate + '% static estimate</h3>' +
        paragraph(f.testCoverage.summary) + '<p><strong>Relevant tests:</strong> ' + e(f.testCoverage.testFiles.join(', ') || 'none found') +
        '</p><ol>' + (gaps || '<li>No additional gaps identified.</li>') + '</ol><h3>Refactoring</h3>' +
        paragraph(f.refactorings.summary) + '<ol>' + (refactorings || '<li>No additional refactorings suggested.</li>') + '</ol></section>';
    }).join('');
    return '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
      '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'">' +
      '<title>' + e(target) + ' · Pull request review</title><style>' +
      'body{max-width:1100px;margin:32px auto;padding:24px;background:#f5f7fb;color:#18243b;font:16px/1.65 system-ui}' +
      'h1,h2,h3{line-height:1.25}h1{font-size:36px;margin-bottom:8px}h2{font-size:26px;overflow-wrap:anywhere}h3{margin-top:30px}' +
      'h4{margin:14px 0 6px}header,section,.summary{padding:28px;background:white;border:1px solid #dce3ee;border-radius:12px;margin:20px 0}' +
      'header{border-top:5px solid #325ed7}.eyebrow,small{color:#53627d}.notice{padding:12px 16px;background:#eef3ff;border-radius:6px}' +
      'table{border-collapse:collapse;width:100%;max-width:650px}th,td{text-align:left;padding:9px 14px;border-bottom:1px solid #e3e8f0}' +
      'td{font-variant-numeric:tabular-nums;font-weight:650}li{margin:18px 0;padding-left:4px}p{overflow-wrap:anywhere}' +
      'pre{padding:16px;background:#f0f3f8;border:1px solid #e0e6ef;border-radius:7px;white-space:pre-wrap;overflow-wrap:anywhere;font-size:13px}' +
      '.comparison{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px}footer{color:#53627d;margin:32px 0;font-size:13px}' +
      '@media(max-width:700px){body{padding:12px;margin:0}header,section,.summary{padding:18px}.comparison{grid-template-columns:1fr}}' +
      '@media print{body{background:white;margin:0}section{break-before:page}pre{break-inside:avoid}}' +
      '</style></head><body><header><div class="eyebrow">MULTI-AGENT CODE REVIEW</div><h1>Pull request review</h1>' +
      paragraph(target) + '<p class="notice">Coverage values are static estimates. Repository tests were not executed.</p></header>' +
      '<div class="summary"><h2>Summary</h2><table><tbody>' + metrics + '</tbody></table><h3>Recommendations</h3><ol>' +
      (recommendations || '<li>No additional recommendations.</li>') + '</ol></div>' + files +
      '<footer>Generated ' + e(report.metadata.analyzedAt) + ' · Duration ' + report.metadata.duration + 'ms</footer></body></html>';
  }
  generateJSONReport(report: ReviewReport): string { return JSON.stringify(report, null, 2); }
}

