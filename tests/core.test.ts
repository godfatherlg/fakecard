import { describe, expect, it } from 'vitest';
import { State } from 'ts-fsrs';
import { isBuried, type CardRecord } from '../src/card';
import {
    highlightToCloze,
    holeAnswer,
    holeHint,
    moveHolesToGroup,
    parseCloze,
    renderClozeHtml,
    selectionToClozeText,
    splitMultilineHighlights,
    withHoleHint,
    wrapOrMoveSelectionToGroup,
    wrapSelection,
} from '../src/cloze';
import { findQuestionNode, outlineGroups, parseOutline, splitNodeText } from '../src/outline';
import { extractClozeLists, extractClozeScopeDrafts, extractClozeScopeRanges, extractClozeScopes, extractIndependentClozeDrafts, extractMarkedHeadingScopes, extractMarkedHeadings, markedHeadingRanges, selectionToGroupedClozeText } from '../src/rules';
import { preserveLineIndent } from '../src/reviewRender';
import { answerTimeBreakdown, imageAnswerCharacters, imageGroupCharacters } from '../src/answerTime';
import { childFailingScore, childScore, effectiveChildScoreReset, hardStreakScore, hasHardStreak } from '../src/childStreak';
import { dailyReviewLimit } from '../src/limit';
import { formatClock, pointsForRatio, slowStopRatio } from '../src/reviewClock';
import { UndoStack } from '../src/reviewUndo';
import { dayStreak, lastDays } from '../src/reviews';
import { matchesQuery, type SearchContext } from '../src/search';
import { suggestFor } from '../src/searchSuggest';
import {
    clampDayStartHour,
    DEFAULT_DAY_START_HOUR,
    msUntilNextStudyDay,
    offsetStudyDayKey,
    recentStudyDayKeys,
    studyDayKey,
    studyDayStart,
} from '../src/studyDay';
import type { FakeCardSettings } from '../src/settings';

function card(partial: Partial<CardRecord> = {}): CardRecord {
    return {
        id: 'c1',
        type: 'qa',
        front: 'hello',
        back: 'world',
        deck: 'x',
        tags: ['t'],
        source: { path: 'note.md' },
        created: '2026-01-01T00:00:00.000Z',
        updated: '2026-01-01T00:00:00.000Z',
        ...partial,
    } as unknown as CardRecord;
}

function context(): SearchContext {
    return { ratedAgo: new Map(), orphanIds: new Set(), now: Date.now() };
}

describe('cloze', () => {
    it('parses group, text and note', () => {
        const [hole] = parseCloze('a{{c1::answer::note}}b');
        expect(hole.group).toBe(1);
        expect(hole.text).toBe('answer');
        expect(hole.hint).toBe('note');
        expect(hole.from).toBe(1);
    });

    it('wraps a selection and keeps the caret after the token', () => {
        const result = wrapSelection('abcd', 1, 3, 2);
        expect(result.text).toBe('a{{c2::bc}}d');
        expect(result.caret).toBe(result.text.length - 1);
    });

    it('reads and rewrites the note without touching the answer', () => {
        const token = '{{c1::answer::old}}';
        expect(holeHint(token)).toBe('old');
        expect(holeAnswer(token)).toBe('answer');
        expect(withHoleHint(token, 'new')).toBe('{{c1::answer::new}}');
        expect(withHoleHint('{{c1::answer}}', 'new')).toBe('{{c1::answer::new}}');
        expect(withHoleHint(token, '')).toBe('{{c1::answer}}');
    });

    it('renders every group as a mask and the asked one in the accent', () => {
        const html = renderClozeHtml('a{{c1::one}}b{{c2::two}}', 'all', 1);
        expect(html).toContain('fakecard-cloze-mask');
        expect(html).toContain('fakecard-cloze-other');
        expect(html).not.toContain('fakecard-cloze-answer');
    });

    it('renders the answer side with no hidden groups', () => {
        const html = renderClozeHtml('a{{c1::one}}', new Set<number>(), 1);
        expect(html).toContain('fakecard-cloze-answer');
        expect(html).not.toContain('fakecard-cloze-mask');
    });

    it('keeps the line break and indent before a per-line hole', () => {
        const html = renderClozeHtml('{{c1::one}}\n  {{c1::two}}', new Set([1]), 1);
        expect(html).toContain('<br>&nbsp;&nbsp;<span');
    });

    it('does not add extra indentation before a per-line hole inside a list', () => {
        const text = [
            '4. 中国诗词大会',
            '    1. 材料:内容',
            '        {{c1::一位嘉宾评论道}}',
            '\t\t{{c1::另有学者认为}}',
        ].join('\n');
        const html = renderClozeHtml(text, new Set([1]), 1);
        expect(html).toContain('<br><span');
        expect(html).not.toContain('&nbsp;');
    });

    it('still keeps indentation for a per-line hole in a plain indented paragraph', () => {
        const html = renderClozeHtml('第一行\n    {{c1::内容}}', new Set([1]), 1);
        expect(html).toContain('<br>&nbsp;&nbsp;&nbsp;&nbsp;<span');
    });

    it('splits one highlight spanning lines into one highlight per line', () => {
        expect(splitMultilineHighlights('==one\n    two=='))
            .toBe('==one==\n    ==two==');
    });

    it('wraps multiline highlight lines without swallowing indentation', () => {
        expect(highlightToCloze('==one\n    two==', 1))
            .toBe('{{c1::one}}\n    {{c1::two}}');
    });

    it('keeps per-line groups when converting a multiline highlight selection', () => {
        expect(selectionToClozeText('==one\n    two=='))
            .toBe('{{c1::one}}\n    {{c2::two}}');
    });

    it('reads a multiline highlight in an indented list continuation', () => {
        const [draft] = extractClozeLists('- 扥扥\n\t==line1\n\tline2==');
        expect(draft.clozeText).toBe('- 扥扥\n\t{{c1::line1}}\n\t{{c1::line2}}');
    });

    it('handles single equals inside a highlight, such as URL parameters', () => {
        expect(highlightToCloze('==见 [[note.pdf#page=4|pdf]] 与 #t=1602==', 1))
            .toBe('{{c1::见 [[note.pdf#page=4|pdf]] 与 #t=1602}}');
        expect(selectionToClozeText('答案:==C== 链接:[=x=](https://a?p=4)'))
            .toBe('答案:{{c1::C}} 链接:[=x=](https://a?p=4)');
    });

    it('splits a whole multi-line Word highlight into one hole per line even with URLs containing =', () => {
        const sample = [
            '- 74.在某校延续多年的"教研沙龙"活动中,老师们积极参与,讨论教学中的热点,难点问题,在相互启发中不断寻找新的教研生长点.下列对该案例中教师角色描述不恰当的是( ). A.研究者 B.合作者 C.管理者 D.学习者',
            '    答案:==C',
            '    解析:本题为选非题.题干中老师们在"教研沙龙"中讨论热点难点问题,在相互启发中寻找新的教研生长点. [[03科一教师观.pdf#page=4|pdf]] [[03科一教师观.pdf#page=6|pdf]] [[03科一教师观01.mp4#t=1602|视频]]',
            '    A项"教育教学的研究者":符合题意.',
            '    B项"合作者":相互合作,符合题意.',
            '    D项"学习者":不断吸收新知,符合题意.',
            '    C项"管理者"指教师对班级,学生或教学事务进行组织,协调与控制;题干描述的是教师之间的教研学术交流,并未体现对人或事务的管理职能,故C项描述不恰当,本题选C.',
            '    技巧:没有上下级命令,体现研究者,合作者,学习者,故选C管理者==',
        ].join('\n');
        const split = splitMultilineHighlights(sample).split('\n');
        expect(split[1]).toBe('    答案:==C==');
        expect(split[2]).toContain('==解析:');
        expect(split[2]).toContain('[[03科一教师观.pdf#page=4|pdf]]');
        expect(split[2]).toContain('视频]]==');
        expect(split[7]).toBe('    ==技巧:没有上下级命令,体现研究者,合作者,学习者,故选C管理者==');

        const converted = selectionToClozeText(sample).split('\n');
        expect(converted[0]).toContain('- 74.');
        expect(converted[1]).toBe('    答案:{{c1::C}}');
        expect(converted[2]).toContain('{{c2::解析:');
        expect(converted[2]).toContain('[[03科一教师观.pdf#page=4|pdf]]');
        expect(converted[7]).toBe(
            '    {{c7::技巧:没有上下级命令,体现研究者,合作者,学习者,故选C管理者}}',
        );

        const [draft] = extractClozeLists(sample);
        const clozeText = draft.clozeText ?? '';
        expect(clozeText.match(/\{\{c1::/g)).toHaveLength(7);
        expect(clozeText).toContain('{{c1::C}}');
        expect(clozeText).not.toContain('==');
        expect(draft.front.match(/\[___\]/g)).toHaveLength(7);
        expect(draft.back).toContain('03科一教师观.pdf#page=4');

        const grouped = selectionToGroupedClozeText(sample);
        expect(grouped.match(/\{\{c1::/g)).toHaveLength(7);
        expect(grouped).not.toContain('{{c2::');
    });

    it('makes each highlighted list item its own draft', () => {
        const drafts = extractClozeLists('- ==one==\n- ==two==');
        expect(drafts).toHaveLength(2);
        expect(drafts[0].clozeText).toBe('- {{c1::one}}');
        expect(drafts[1].clozeText).toBe('- {{c1::two}}');
    });

    it('keeps nested list items inside their first-level item card', () => {
        const drafts = extractClozeLists('- parent\n  - ==child==');
        expect(drafts).toHaveLength(1);
        expect(drafts[0].clozeText).toBe('- parent\n  - {{c1::child}}');
    });

    it('splits only first-level items for ordered and unordered lists', () => {
        const ordered = extractClozeLists([
            '1. ==一级甲==',
            '   - ==子项甲一==',
            '   - ==子项甲二==',
            '2. ==一级乙==',
            '   - ==子项乙==',
        ].join('\n'));
        expect(ordered).toHaveLength(2);
        expect(ordered[0].clozeText).toBe(
            '1. {{c1::一级甲}}\n   - {{c1::子项甲一}}\n   - {{c1::子项甲二}}',
        );
        expect(ordered[1].clozeText).toBe('2. {{c1::一级乙}}\n   - {{c1::子项乙}}');

        const unordered = extractClozeLists([
            '- ==一级甲==',
            '  1. ==子项甲==',
            '- ==一级乙==',
        ].join('\n'));
        expect(unordered).toHaveLength(2);
        expect(unordered[0].clozeText).toBe(
            '- {{c1::一级甲}}\n  1. {{c1::子项甲}}',
        );
        expect(unordered[1].clozeText).toBe('- {{c1::一级乙}}');
    });

    it('keeps loose nested lists with their first-level item', () => {
        const drafts = extractClozeLists('- parent\n\n  - ==child==\n- ==next==');
        expect(drafts).toHaveLength(2);
        expect(drafts[0].clozeText).toBe('- parent\n\n  - {{c1::child}}');
        expect(drafts[1].clozeText).toBe('- {{c1::next}}');
    });

    it('can keep one grouped text and emit one draft per group', () => {
        const drafts = extractClozeLists('- ==one==\n- ==two==', undefined, 'groups');
        expect(drafts).toHaveLength(2);
        expect(drafts.map((draft) => draft.clozeGroup)).toEqual([1, 2]);
        expect(drafts[0].clozeGroupId).toBe(drafts[1].clozeGroupId);
        expect(drafts[0].clozeText).toBe('- {{c1::one}}\n- {{c2::two}}');
    });

    it('groups all highlights inside a first-level list item as one group', () => {
        const markdown = [
            '1. ==一级甲==',
            '   - ==子项甲一==',
            '   - ==子项甲二==',
            '2. ==一级乙==',
            '   - ==子项乙==',
        ].join('\n');
        const drafts = extractClozeLists(markdown, undefined, 'groups');
        expect(drafts).toHaveLength(2);
        expect(drafts.map((draft) => draft.clozeGroup)).toEqual([1, 2]);
        expect(drafts[0].clozeGroupId).toBe(drafts[1].clozeGroupId);
        expect(drafts[0].clozeText).toBe([
            '1. {{c1::一级甲}}',
            '   - {{c1::子项甲一}}',
            '   - {{c1::子项甲二}}',
            '2. {{c2::一级乙}}',
            '   - {{c2::子项乙}}',
        ].join('\n'));
        expect(drafts[1].clozeText).toBe(drafts[0].clozeText);
    });

    it('assigns one group per first-level item when converting a selection', () => {
        expect(selectionToGroupedClozeText([
            '1. ==一级甲==',
            '   - ==子项甲一==',
            '   - ==子项甲二==',
            '2. ==一级乙==',
            '   - ==子项乙==',
        ].join('\n'))).toBe([
            '1. {{c1::一级甲}}',
            '   - {{c1::子项甲一}}',
            '   - {{c1::子项甲二}}',
            '2. {{c2::一级乙}}',
            '   - {{c2::子项乙}}',
        ].join('\n'));

        expect(selectionToGroupedClozeText([
            '- ==无序一==',
            '  1. ==有序子项==',
            '- ==无序二==',
        ].join('\n'))).toBe([
            '- {{c1::无序一}}',
            '  1. {{c1::有序子项}}',
            '- {{c2::无序二}}',
        ].join('\n'));
    });

    it('moves the hole under the cursor and reports an emptied group', () => {
        const text = 'a {{c1::one}} b {{c2::two}}';
        const at = text.indexOf('one') + 1;
        const result = moveHolesToGroup(text, at, at, 2);
        expect(result.text).toBe('a {{c2::one}} b {{c2::two}}');
        expect(result.changed).toBe(1);
        expect(result.emptiedGroups).toEqual([1]);
        expect(result.newGroup).toBe(false);
    });

    it('reports a move into a group that did not exist', () => {
        const result = moveHolesToGroup('{{c1::one}}', 4, 4, 3);
        expect(result.text).toBe('{{c3::one}}');
        expect(result.newGroup).toBe(true);
    });

    it('wraps a plain selection into the requested group', () => {
        const text = 'a plain answer here';
        const from = text.indexOf('plain');
        const result = wrapOrMoveSelectionToGroup(text, from, from + 'plain'.length, 2);
        expect(result.text).toBe('a {{c2::plain}} answer here');
        expect(result.changed).toBe(1);
        expect(result.newGroup).toBe(true);
    });

    it('does not nest a hole when the selection is already a hole', () => {
        const text = '{{c1::one}}';
        const from = text.indexOf('one');
        const result = wrapOrMoveSelectionToGroup(text, from, from + 3, 2);
        expect(result.text).toBe('{{c2::one}}');
        expect(result.changed).toBe(1);
    });

    it('wraps a multiline selection one line at a time', () => {
        const result = wrapOrMoveSelectionToGroup('- one\n- two', 0, 11, 2);
        expect(result.text).toBe('- {{c2::one}}\n- {{c2::two}}');
        expect(result.changed).toBe(1);
    });

    it('reads a highlighted paragraph that is not a list', () => {
        const [draft] = extractClozeLists('扥扥\n\t==line1\n\tline2==');
        expect(draft.clozeText).toBe('扥扥\n\t{{c1::line1}}\n\t{{c1::line2}}');
    });

    it('turns temporary Markdown cloze text into independent list drafts', () => {
        const drafts = extractIndependentClozeDrafts('- {{c1::one}}\n- {{c2::two}}');
        expect(drafts).toHaveLength(2);
        expect(drafts.map((draft) => draft.clozeText)).toEqual([
            '- {{c1::one}}',
            '- {{c1::two}}',
        ]);
    });

    it('keeps nested list items inside the first-level card for edited selection text', () => {
        const initial = selectionToGroupedClozeText(
            '1. ==一级甲==\n   - ==子项甲==\n   - ==子项乙==\n2. ==一级乙==',
        );
        expect(initial).toBe(
            '1. {{c1::一级甲}}\n   - {{c1::子项甲}}\n   - {{c1::子项乙}}\n2. {{c2::一级乙}}',
        );
        const drafts = extractIndependentClozeDrafts(initial);
        expect(drafts).toHaveLength(2);
        expect(drafts[0].clozeText).toBe(
            '1. {{c1::一级甲}}\n   - {{c1::子项甲}}\n   - {{c1::子项乙}}',
        );
        expect(drafts[1].clozeText).toBe('2. {{c1::一级乙}}');
    });

    it('keeps nested sublists inside ordered first-level items for file drafts', () => {
        const note = [
            '1. 一级甲',
            '   - ==子项甲==',
            '2. 一级乙',
            '   - ==子项乙==',
        ].join('\n');
        expect(extractClozeScopes(note)).toEqual([
            '1. 一级甲\n   - ==子项甲==',
            '2. 一级乙\n   - ==子项乙==',
        ]);
        const drafts = extractClozeScopeDrafts(note, 'items');
        expect(drafts).toHaveLength(2);
        expect(drafts[0].clozeText).toBe('1. 一级甲\n   - {{c1::子项甲}}');
        expect(drafts[1].clozeText).toBe('2. 一级乙\n   - {{c1::子项乙}}');

        const grouped = extractClozeScopeDrafts(note, 'groups');
        expect(grouped).toHaveLength(2);
        expect(grouped.map((draft) => draft.clozeGroup)).toEqual([1, 1]);
        expect(grouped[0].clozeText).toBe('1. 一级甲\n   - {{c1::子项甲}}');
        expect(grouped[1].clozeText).toBe('2. 一级乙\n   - {{c1::子项乙}}');
    });

    it('converts highlights before an independent draft is edited', () => {
        const initial = selectionToClozeText('- ==one==\n- ==two==');
        expect(initial).toBe('- {{c1::one}}\n- {{c2::two}}');
        const drafts = extractIndependentClozeDrafts(initial);
        expect(drafts.map((draft) => draft.clozeText)).toEqual([
            '- {{c1::one}}',
            '- {{c1::two}}',
        ]);
    });

    it('scopes a whole note to top-level list items instead of the article', () => {
        const note = [
            '# 总论',
            '这是前言',
            '## 第一节',
            '- 麻黄汤',
            '  - 组成：==麻黄==、==桂枝==',
            '  - 主治：==外感风寒==',
            '- 桂枝汤',
            '  - 组成：==桂枝==',
        ].join('\n');
        expect(extractClozeScopes(note)).toEqual([
            '- 麻黄汤\n  - 组成：==麻黄==、==桂枝==\n  - 主治：==外感风寒==',
            '- 桂枝汤\n  - 组成：==桂枝==',
        ]);

        const items = extractClozeScopeDrafts(note, 'items');
        expect(items).toHaveLength(2);
        expect(items[0].clozeText).toBe(
            '- 麻黄汤\n  - 组成：{{c1::麻黄}}、{{c1::桂枝}}\n  - 主治：{{c1::外感风寒}}',
        );
        expect(items[0].clozeText).not.toContain('# 总论');
        expect(items[0].clozeText).not.toContain('## 第一节');
        expect(items[1].clozeText).toBe('- 桂枝汤\n  - 组成：{{c1::桂枝}}');

        const groups = extractClozeScopeDrafts(note, 'groups');
        expect(groups.map((draft) => draft.clozeGroup)).toEqual([1, 1]);
        expect(groups[0].clozeText).toContain('{{c1::麻黄}}');
        expect(groups[0].clozeText).toContain('{{c1::外感风寒}}');
        expect(groups[0].clozeText).not.toContain('- 桂枝汤');
        expect(groups[0].clozeGroupId).not.toBe(groups[1].clozeGroupId);
    });

    it('scopes highlighted prose to its lowest heading section', () => {
        const note = [
            '# 总论',
            '总论内容',
            '## 麻黄汤',
            '组成：==麻黄==、==桂枝==',
            '主治：==外感风寒==',
            '## 桂枝汤',
            '组成：==桂枝==',
        ].join('\n');
        expect(extractClozeScopes(note)).toEqual([
            '## 麻黄汤\n\n组成：==麻黄==、==桂枝==\n主治：==外感风寒==',
            '## 桂枝汤\n\n组成：==桂枝==',
        ]);

        const items = extractClozeScopeDrafts(note, 'items');
        expect(items).toHaveLength(2);
        expect(items[0].clozeText).not.toContain('# 总论');
        expect(items[0].clozeText).toContain('{{c1::麻黄}}');
        expect(items[0].clozeText).toContain('{{c1::外感风寒}}');

        const groups = extractClozeScopeDrafts(note, 'groups');
        expect(groups.map((draft) => draft.clozeGroup)).toEqual([1, 2, 1]);
    });

    it('round-trips scoped temporary Markdown without leaking whole sections', () => {
        const note = [
            '# 总论',
            '## 第一节',
            '- 麻黄汤',
            '  - 组成：==麻黄==',
            '  - 主治：==外感风寒==',
        ].join('\n');
        const initial = extractClozeScopes(note).map((scope) => selectionToGroupedClozeText(scope)).join('\n\n');
        expect(initial).toBe('- 麻黄汤\n  - 组成：{{c1::麻黄}}\n  - 主治：{{c1::外感风寒}}');
        const groups = extractClozeScopeDrafts(initial, 'groups');
        expect(groups.map((draft) => draft.clozeGroup)).toEqual([1]);
        expect(groups[0].clozeText).not.toContain('# 总论');
    });

    it('returns character ranges for each independent file card scope', () => {
        const text = [
            '- 麻黄汤',
            '  - 组成：{{c1::麻黄}}',
            '  - 主治：{{c2::外感风寒}}',
            '',
            '- 桂枝汤',
            '  - 组成：{{c1::桂枝}}',
        ].join('\n');
        const ranges = extractClozeScopeRanges(text);
        expect(ranges).toHaveLength(2);
        expect(text.slice(ranges[0].from, ranges[0].to)).toBe(
            '- 麻黄汤\n  - 组成：{{c1::麻黄}}\n  - 主治：{{c2::外感风寒}}',
        );
        expect(text.slice(ranges[1].from, ranges[1].to)).toBe('- 桂枝汤\n  - 组成：{{c1::桂枝}}');
    });

    it('scopes marked Q&A headings to their own sections', () => {
        const note = [
            '# 总论',
            '总论说明',
            '## 麻黄汤 *',
            '组成：==麻黄==、==桂枝==',
            '### 用法',
            '水煎服',
            '## 桂枝汤 *',
            '组成：==桂枝==',
        ].join('\n');
        expect(extractMarkedHeadingScopes(note, '*')).toEqual([
            '## 麻黄汤 *\n组成：==麻黄==、==桂枝==\n### 用法\n水煎服',
            '## 桂枝汤 *\n组成：==桂枝==',
        ]);
    });

    it('keeps highlights inside marked-heading Q&A sections out of cloze extraction', () => {
        const note = [
            '## 麻黄汤 *',
            '组成：==麻黄==、==桂枝==',
            '### 用法',
            '水煎服',
            '## 其他',
            '- 适用：==外感风寒==',
        ].join('\n');
        const ranges = markedHeadingRanges(note, '*');
        expect(ranges).toEqual([{ from: 0, to: 3 }]);
        expect(extractMarkedHeadings(note, '*').map((d) => d.front)).toEqual(['麻黄汤']);
        expect(extractClozeLists(note, undefined, 'items', ranges).map((d) => d.clozeText))
            .toEqual(['- 适用：{{c1::外感风寒}}']);
    });
});

describe('outline', () => {
    const root = parseOutline('root\n  - a\n  - b{{c1::x}}');

    it('builds depths and keeps holes on the node', () => {
        expect(root.children).toHaveLength(2);
        expect(root.children[1].text).toContain('{{c1::x}}');
        expect(root.children[1].holes).toHaveLength(1);
    });

    it('splits a node into pieces with offsets and notes', () => {
        const pieces = splitNodeText('a{{c1::b::h}}c', new Set([1]));
        expect(pieces.map((piece) => piece.text)).toEqual(['a', 'b', 'c']);
        expect(pieces[1].masked).toBe(true);
        expect(pieces[1].hint).toBe('h');
        expect(pieces[1].from).toBe(1);
    });

    it('finds the node a group asks about', () => {
        expect(findQuestionNode(root, 1)?.text).toBe('b{{c1::x}}');
        expect(outlineGroups(root)).toEqual([1]);
    });

    it('splits a whole-node hole as one masked piece with its note', () => {
        const tree = parseOutline('- {{c1::整节点::提示}}\n  - 子节点');
        const node = tree.children[0];
        expect(node.wholeHole).toBe(1);
        expect(findQuestionNode(tree, 1)).toBe(node);
        expect(splitNodeText(node.text, new Set([1]))).toEqual([{
            text: '整节点',
            masked: true,
            group: 1,
            hint: '提示',
            from: 0,
            to: node.text.length,
        }]);
    });
});

describe('answer time', () => {
    it('multiplies one pass by the passes and adds the first pass once', () => {
        const breakdown = answerTimeBreakdown(card({ back: 'x'.repeat(40) }), 10, {
            secondsPerChunk: 10,
            passes: 3,
            firstPassSeconds: 20,
            historyWeight: 0,
            memoryWeight: 0,
        });
        expect(breakdown.onePass).toBe(20);
        expect(breakdown.firstPass).toBe(40);
        expect(breakdown.seconds).toBe(80);
    });

    it('gives a hard card more room with a positive memory weight', () => {
        const fsrs = {
            state: State.Review,
            due: new Date(),
            last_review: new Date(),
            reps: 5,
            difficulty: 9,
            stability: 10,
            scheduled_days: 10,
        };
        const neutral = answerTimeBreakdown(card({ back: 'x'.repeat(40), fsrs: fsrs as never }), 10, {
            secondsPerChunk: 10,
            passes: 1,
            firstPassSeconds: 0,
            historyWeight: 0,
            memoryWeight: 0,
        });
        const hard = answerTimeBreakdown(card({ back: 'x'.repeat(40), fsrs: fsrs as never }), 10, {
            secondsPerChunk: 10,
            passes: 1,
            firstPassSeconds: 0,
            historyWeight: 0,
            memoryWeight: 20,
        });
        expect(hard.seconds).toBeGreaterThan(neutral.seconds);
    });

    it('uses the default whole-picture count for image cards without a framed character', () => {
        const imageCard = card({
            type: 'image',
            image: { path: 'img.png', groups: [{ id: 1, masks: [{ x: 0, y: 0, w: 1, h: 1 }] }] },
        });
        expect(imageAnswerCharacters(imageCard)).toBe(203);
        const breakdown = answerTimeBreakdown(imageCard, 10, {
            secondsPerChunk: 10,
            passes: 3,
            firstPassSeconds: 20,
            historyWeight: 0,
            memoryWeight: 0,
        });
        expect(breakdown.characters).toBe(203);
        expect(breakdown.lengthSeconds).toBeCloseTo(203 / 40 * 10);
    });

    it('sizes the masked area from one framed character instead of the default count', () => {
        const charBox = { x: 0, y: 0, w: 0.02, h: 0.02 };
        expect(imageGroupCharacters([{ x: 0.2, y: 0.2, w: 0.1, h: 0.2 }], charBox, 200)).toBe(53);
        // Overlapping masks count their union once, not twice.
        expect(imageGroupCharacters([
            { x: 0.2, y: 0.2, w: 0.1, h: 0.1 },
            { x: 0.2, y: 0.2, w: 0.1, h: 0.1 },
        ], charBox, 200)).toBe(31);
        // A tiny mask smaller than the old 5% grid cell is still measured exactly.
        expect(imageGroupCharacters([{ x: 0.111, y: 0.111, w: 0.01, h: 0.01 }], charBox, 200)).toBe(4);
        // Without the reference frame, the default whole-picture share is unchanged.
        expect(imageGroupCharacters([{ x: 0.2, y: 0.2, w: 0.1, h: 0.2 }], undefined, 200)).toBe(7);
    });

    it('feeds the framed-character estimate into the answer time breakdown', () => {
        const imageCard = card({
            type: 'image',
            image: {
                path: 'img.png',
                groups: [{ id: 1, masks: [{ x: 0.2, y: 0.2, w: 0.1, h: 0.2 }] }],
                charBox: { x: 0, y: 0, w: 0.02, h: 0.02 },
            },
        });
        const breakdown = answerTimeBreakdown(imageCard, 10, {
            secondsPerChunk: 10,
            passes: 1,
            firstPassSeconds: 0,
            historyWeight: 0,
            memoryWeight: 0,
        });
        expect(breakdown.characters).toBe(53);
        expect(breakdown.lengthSeconds).toBeCloseTo(53 / 40 * 10);
    });
});

describe('child score', () => {
    it('counts Again as two and Hard as one, and stops at a normal Good', () => {
        expect(childScore([{ rating: 1 }, { rating: 2 }, { rating: 3 }])).toBe(3);
    });

    it('counts a slow Hard and stops at a good pass', () => {
        expect(childScore([{ rating: 2, slow: true }])).toBe(2);
        expect(childScore([{ rating: 3, slow: true }, { rating: 2 }])).toBe(0);
    });

    it('reports a streak at the threshold', () => {
        expect(hardStreakScore([2, 2], 2)).toBe(2);
        expect(hardStreakScore([2, 3], 2)).toBe(1);
        expect(hasHardStreak([2, 2], 2)).toBe(true);
        expect(hasHardStreak([2, 3], 2)).toBe(false);
    });

    it('does not let a new card first review trigger the child score', () => {
        expect(childFailingScore([{ rating: 1, wasNew: true, slowPoints: 20 }])).toBe(0);
        expect(childFailingScore([
            { rating: 2, wasNew: false },
            { rating: 1, wasNew: true, slowPoints: 20 },
        ])).toBe(1);
    });

    it('counts a new card first day only once when learning steps repeat it', () => {
        const first = new Date(2026, 11, 15, 9, 0).toISOString();
        const oneMinute = new Date(2026, 11, 15, 9, 1).toISOString();
        const tenMinutes = new Date(2026, 11, 15, 9, 10).toISOString();
        const nextDay = new Date(2026, 11, 16, 9, 0).toISOString();

        expect(childFailingScore([
            { rating: 1, wasNew: false, at: tenMinutes, slowPoints: 0.5 },
            { rating: 1, wasNew: false, at: oneMinute, slowPoints: 0.5 },
            { rating: 1, wasNew: true, at: first, slowPoints: 0.5 },
        ])).toBe(2.5);

        expect(childFailingScore([
            { rating: 2, wasNew: false, at: nextDay },
            { rating: 1, wasNew: false, at: tenMinutes, slowPoints: 0.5 },
            { rating: 1, wasNew: false, at: oneMinute, slowPoints: 0.5 },
            { rating: 1, wasNew: true, at: first, slowPoints: 0.5 },
        ])).toBe(3.5);
    });

    it('counts the first review when learning steps are off', () => {
        const first = new Date(2026, 11, 15, 9, 0).toISOString();
        expect(childFailingScore([
            { rating: 1, wasNew: true, at: first, slowPoints: 0.5 },
        ], 2, false)).toBe(2.5);
        expect(childFailingScore([
            { rating: 1, wasNew: true, at: first, slowPoints: 0.5 },
        ], 2, true)).toBe(0);
    });

    it('scores only the last review while a new card learning flow spans days', () => {
        const first = new Date(2026, 11, 15, 23, 50).toISOString();
        const sameNight = new Date(2026, 11, 15, 23, 51).toISOString();
        const nextDay = new Date(2026, 11, 16, 0, 5).toISOString();

        // First wasNew review and earlier follow-ups are collapsed to the last Hard.
        expect(childFailingScore([
            { rating: 2, wasNew: false, at: nextDay },
            { rating: 2, wasNew: false, at: sameNight },
            { rating: 2, wasNew: true, at: first },
        ], 2, true, true)).toBe(1);

        // A flowing Again keeps its configured weight and slow points.
        expect(childFailingScore([
            { rating: 1, wasNew: false, at: nextDay, slowPoints: 0.5 },
            { rating: 2, wasNew: false, at: sameNight },
            { rating: 2, wasNew: true, at: first },
        ], 2, true, true)).toBe(2.5);

        // A Good at the end of the flow ends the failing run.
        expect(childFailingScore([
            { rating: 3, wasNew: false, at: nextDay },
            { rating: 2, wasNew: false, at: sameNight },
            { rating: 2, wasNew: true, at: first },
        ], 2, true, true)).toBe(0);

        // The first review alone still never counts.
        expect(childFailingScore([
            { rating: 2, wasNew: true, at: first },
        ], 2, true, true)).toBe(0);
    });

    it('ignores reviews at or before a manual failing-score reset', () => {
        const before = new Date(2026, 11, 18, 9, 0).toISOString();
        const reset = new Date(2026, 11, 18, 10, 0).toISOString();
        const after = new Date(2026, 11, 18, 11, 0).toISOString();

        expect(childFailingScore([
            { rating: 2, wasNew: false, at: after },
            { rating: 2, wasNew: false, at: reset },
            { rating: 1, wasNew: false, at: before },
        ], 2, true, false, reset)).toBe(1);

        expect(childFailingScore([
            { rating: 2, wasNew: false, at: reset },
            { rating: 1, wasNew: false, at: before },
        ], 2, true, false, reset)).toBe(0);
    });

    it('starts a parent over from its last graduated child', () => {
        const parent = card({ id: 'parent', childScoreResetAt: undefined });
        const graduated = card({
            id: 'child',
            childOf: 'parent',
            graduated: true,
            graduatedAt: '2026-12-18T18:00:00.000Z',
        });
        const before = new Date(2026, 10, 20, 11, 25).toISOString();
        const after = new Date(2026, 11, 19, 9, 0).toISOString();
        const logs = [
            { rating: 2, wasNew: false, at: after },
            { rating: 2, wasNew: false, at: before },
            { rating: 2, wasNew: false, at: before },
            { rating: 2, wasNew: false, at: before },
        ];

        // The parent returns after graduation; old Hard ratings are ignored.
        expect(effectiveChildScoreReset(parent, [parent, graduated]))
            .toBe('2026-12-18T18:00:00.000Z');
        expect(childFailingScore(
            logs,
            2,
            true,
            false,
            effectiveChildScoreReset(parent, [parent, graduated]),
        )).toBe(1);

        // Older data has no graduatedAt: updated marks the graduation.
        const legacyChild = card({
            id: 'legacy-child',
            childOf: 'parent',
            graduated: true,
            updated: '2026-12-18T18:15:50.342Z',
        });
        expect(effectiveChildScoreReset(parent, [parent, legacyChild]))
            .toBe('2026-12-18T18:15:50.342Z');

        // A later manual reset wins; unrelated or ungraduated children do not.
        const resetLater = card({
            id: 'parent',
            childScoreResetAt: '2026-12-19T10:00:00.000Z',
        });
        const otherParentChild = card({
            id: 'other-child',
            childOf: 'other',
            graduated: true,
            graduatedAt: '2026-12-19T12:00:00.000Z',
        });
        const activeChild = card({
            id: 'active-child',
            childOf: 'parent',
            graduated: false,
            updated: '2026-12-19T12:00:00.000Z',
        });
        expect(effectiveChildScoreReset(resetLater, [resetLater, graduated, legacyChild, otherParentChild, activeChild]))
            .toBe('2026-12-19T10:00:00.000Z');
    });
});

describe('search', () => {
    const fsrs = {
        state: State.Review,
        due: new Date(Date.now() - 86400000),
        last_review: new Date(Date.now() - 2 * 86400000),
        reps: 4,
        difficulty: 5,
        stability: 3,
        scheduled_days: 2,
    };
    const due = card({ deck: '方剂', tags: ['麻黄'], fsrs: fsrs as never });

    it('matches deck, tag and due', () => {
        expect(matchesQuery(due, 'deck:方剂 tag:麻黄 is:due', context())).toBe(true);
        expect(matchesQuery(due, 'deck:其他', context())).toBe(false);
        expect(matchesQuery(due, 'tag:麻黄 -tag:桂枝', context())).toBe(true);
    });

    it('matches numeric properties', () => {
        expect(matchesQuery(due, 'prop:due<7 prop:ivl>=2', context())).toBe(true);
        expect(matchesQuery(due, 'prop:reps>10', context())).toBe(false);
    });

    it('matches recall path and differentiation notes in free text and dedicated operators', () => {
        const noted = card({
            pathPoint: '先确认逆时针方向',
            differentiationPoint: '与旋前肌损伤区分',
        });
        expect(matchesQuery(noted, '逆时针', context())).toBe(true);
        expect(matchesQuery(noted, '旋前肌', context())).toBe(true);
        expect(matchesQuery(noted, 'path:逆时针', context())).toBe(true);
        expect(matchesQuery(noted, 'diff:旋前肌', context())).toBe(true);
        expect(matchesQuery(noted, 'path:旋前肌', context())).toBe(false);
        expect(matchesQuery(noted, 'diff:逆时针', context())).toBe(false);
        expect(matchesQuery(noted, 'front:逆时针', context())).toBe(false);
        expect(matchesQuery(noted, 'back:逆时针', context())).toBe(false);
        expect(suggestFor('pa', 'pa'.length, { decks: [], tags: [] })?.items.map((i) => i.insert))
            .toContain('path:');
        expect(suggestFor('di', 'di'.length, { decks: [], tags: [] })?.items.map((i) => i.insert))
            .toContain('diff:');
    });

    it('matches and suggests reading-card type', () => {
        const reading = card({ type: 'read' });
        expect(matchesQuery(reading, 'type:read', context())).toBe(true);
        expect(matchesQuery(due, 'type:read', context())).toBe(false);
        expect(matchesQuery(reading, '-type:read', context())).toBe(false);
        const result = suggestFor('type:r', 'type:r'.length, { decks: [], tags: [] });
        expect(result?.items.map((item) => item.insert)).toEqual(['type:read']);
    });

    it('matches buried cards separately from due ones', () => {
        const buried = card({
            buriedUntil: new Date(Date.now() + 86400000).toISOString(),
            fsrs: fsrs as never,
        });
        expect(matchesQuery(buried, 'is:buried', context())).toBe(true);
        expect(matchesQuery(buried, 'is:due', context())).toBe(false);
        expect(matchesQuery(buried, '-is:buried', context())).toBe(false);
    });

    it('finds one card by exact card ID, with or without the id: prefix', () => {
        const byId = card({ id: 'c_123_abc', front: 'unrelated question', back: 'unrelated answer' });
        expect(matchesQuery(byId, 'c_123_abc', context())).toBe(true);
        expect(matchesQuery(byId, 'C_123_ABC', context())).toBe(true);
        expect(matchesQuery(byId, 'id:c_123_abc', context())).toBe(true);
        expect(matchesQuery(byId, 'id:C_123_ABC', context())).toBe(true);
        expect(matchesQuery(byId, 'id:c_123', context())).toBe(false);
        expect(matchesQuery(byId, 'c_123', context())).toBe(false);
        expect(matchesQuery(due, 'id:c_123_abc', context())).toBe(false);
        expect(matchesQuery(due, 'c_123_abc', context())).toBe(false);
        expect(matchesQuery(byId, 'unrelated question', context())).toBe(true);
    });
});

describe('review clock', () => {
    const settings = {
        answerTimeSlowStep: 0.5,
        answerTimeSlowPoints: 0.5,
    } as FakeCardSettings;

    it('formats m:ss and clamps negatives', () => {
        expect(formatClock(0)).toBe('0:00');
        expect(formatClock(65)).toBe('1:05');
        expect(formatClock(-3)).toBe('0:00');
    });

    it('counts half a point per step past the budget', () => {
        expect(pointsForRatio(1.4, settings)).toBe(0);
        expect(pointsForRatio(1.5, settings)).toBe(0.5);
        expect(pointsForRatio(2, settings)).toBe(1);
        expect(pointsForRatio(10, settings)).toBe(1);
    });

    it('turns scoring off at zero points per step', () => {
        expect(pointsForRatio(3, { ...settings, answerTimeSlowPoints: 0 } as FakeCardSettings)).toBe(0);
    });

    it('does not freeze the clock before the second slow step can show', () => {
        expect(slowStopRatio(settings)).toBe(2);
        expect(pointsForRatio(1.5, settings)).toBe(0.5);
        expect(pointsForRatio(2, settings)).toBe(1);
        expect(slowStopRatio({ ...settings, answerTimeSlowStep: 1 } as FakeCardSettings)).toBe(3);
        expect(slowStopRatio({ ...settings, answerTimeSlowStep: 0.1 } as FakeCardSettings)).toBe(1.5);
    });
});

describe('undo stack', () => {
    it('pops newest first and clears at a session boundary', () => {
        const stack = new UndoStack();
        stack.push({ cardId: 'a', index: 0, snapshots: [] });
        stack.push({ cardId: 'b', index: 1, snapshots: [] });
        expect(stack.size).toBe(2);
        expect(stack.pop()?.cardId).toBe('b');
        stack.clear();
        expect(stack.size).toBe(0);
        expect(stack.pop()).toBeUndefined();
    });
});

describe('daily limit', () => {
    const base = { base: 100, boost: 0, adaptive: true };

    it('leaves the configured limit alone when adaptive is off', () => {
        expect(dailyReviewLimit({ ...base, adaptive: false, yesterday: [] })).toBe(100);
    });

    it('needs ten reviews before acting', () => {
        const nine = Array.from({ length: 9 }, () => ({ rating: 1 }));
        expect(dailyReviewLimit({ ...base, yesterday: nine })).toBe(100);
    });

    it('shrinks after a bad day and grows after a good one', () => {
        const bad = Array.from({ length: 10 }, (_, i) => ({ rating: i < 5 ? 3 : 1 }));
        const good = Array.from({ length: 10 }, () => ({ rating: 3 }));
        expect(dailyReviewLimit({ ...base, yesterday: bad })).toBe(80);
        expect(dailyReviewLimit({ ...base, yesterday: good })).toBe(110);
    });

    it('counts the boost before applying the percentage', () => {
        const bad = Array.from({ length: 10 }, () => ({ rating: 1 }));
        expect(dailyReviewLimit({ ...base, boost: 20, yesterday: bad })).toBe(96);
    });
});

describe('bury', () => {
    // Burying means "not again until tomorrow": the deadline is the end of the
    // local day, so the card must come back the moment the date rolls over.
    const deadline = '2026-05-02T00:00:00.000Z';

    it('hides a card until the deadline and returns it afterwards', () => {
        const buried = card({ buriedUntil: deadline });
        expect(isBuried(buried, Date.parse('2026-05-01T23:59:59.999Z'))).toBe(true);
        expect(isBuried(buried, Date.parse(deadline))).toBe(false);
        expect(isBuried(buried, Date.parse('2026-05-02T09:00:00.000Z'))).toBe(false);
    });

    it('treats a missing or unreadable deadline as not buried', () => {
        expect(isBuried(card(), Date.parse(deadline))).toBe(false);
        expect(isBuried(card({ buriedUntil: 'not a date' }), Date.parse(deadline))).toBe(false);
    });
});

describe('study day rollover', () => {
    it('rolls over at 4 AM by default, and at any configured hour', () => {
        expect(DEFAULT_DAY_START_HOUR).toBe(4);
        expect(studyDayKey(new Date(2026, 11, 19, 3, 59, 59))).toBe('2026-12-18');
        expect(studyDayKey(new Date(2026, 11, 19, 4, 0, 0))).toBe('2026-12-19');
        expect(studyDayKey(new Date(2026, 11, 19, 0, 5), 0)).toBe('2026-12-19');
        expect(studyDayKey(new Date(2026, 11, 19, 22, 59), 23)).toBe('2026-12-18');
        expect(studyDayKey(new Date(2026, 11, 19, 23, 0), 23)).toBe('2026-12-19');
    });

    it('clamps stored or hand-edited rollover hours', () => {
        expect(clampDayStartHour(undefined)).toBe(4);
        expect(clampDayStartHour('nope')).toBe(4);
        expect(clampDayStartHour(-3)).toBe(0);
        expect(clampDayStartHour(99)).toBe(23);
        expect(clampDayStartHour(6.9)).toBe(6);
    });

    it('builds offsets, recent windows and the next boundary', () => {
        const late = new Date(2026, 11, 31, 2, 0); // study day 2026-12-30 at 4 AM
        expect(offsetStudyDayKey(late, -1)).toBe('2026-12-29');
        expect(offsetStudyDayKey(late, 1)).toBe('2026-12-31');
        expect(recentStudyDayKeys(late, 3)).toEqual([
            '2026-12-28',
            '2026-12-29',
            '2026-12-30',
        ]);
        expect(msUntilNextStudyDay(new Date(2026, 11, 19, 3, 0), 4)).toBe(60 * 60 * 1000);
        expect(msUntilNextStudyDay(new Date(2026, 11, 19, 4, 0), 4)).toBe(24 * 60 * 60 * 1000);
        expect(msUntilNextStudyDay(new Date(2026, 11, 19, 23, 0), 0)).toBe(60 * 60 * 1000);
        expect(studyDayStart(new Date(2026, 11, 19, 2, 0)).getDate()).toBe(18);
    });

    it('windows today and the streak around the configured study day', () => {
        const now = new Date(2026, 11, 19, 2, 0); // study day 2026-12-18 under 4 AM
        const entry = [{ cardId: 'c1', at: now.toISOString(), rating: 3, wasNew: false }];
        const history = new Map([
            ['2026-12-16', entry],
            ['2026-12-17', entry],
            ['2026-12-18', entry],
            ['2026-12-19', entry],
        ]);
        expect([...lastDays(history, 2, 4, now).keys()]).toEqual(['2026-12-17', '2026-12-18']);
        expect(dayStreak(history, 4, now)).toBe(3);
        expect(dayStreak(history, 0, now)).toBe(4);
        expect([...lastDays(history, 1, 0, now).keys()]).toEqual(['2026-12-19']);
    });
});

describe('preserve line indent', () => {
    it('leaves list continuations to Obsidian instead of adding a second guide', () => {
        const text = [
            '4. 中国诗词大会',
            '    1. 材料:在我国2017年春节期间, 央视一档以古诗词为主要内容的文化综艺节目《中国诗词大会》, 吸引了无数低头玩手机的年轻人',
            '        一位嘉宾评论道:中国人的诗心一直都在, 但需要被激活',
            '\t\t另有学者认为, 中国古典诗词是一座巨大的精神宝库, 它唤醒了中国人内心深处的文化自信',
        ].join('\n');
        const out = preserveLineIndent(text);
        expect(out).toBe(text);
        expect(out).not.toContain('fakecard-indent-block');
    });

    it('does not draw guides for flat-list continuations, which Obsidian renders plain', () => {
        const out = preserveLineIndent([
            '- 甲',
            '      乙续行',
        ].join('\n'));
        expect(out).toBe('- 甲\n      乙续行');
        expect(out).not.toContain('fakecard-indent-block');
    });

    it('keeps plain non-list indentation levels unchanged', () => {
        const out = preserveLineIndent('普通\n    一级\n        二级');
        expect(out).toContain('data-level="1" style="--fakecard-level:1">一级');
        expect(out).toContain('data-level="2" style="--fakecard-level:2">二级');
    });

    it('uses tab stops for indentation and keeps non-list tabs consistent', () => {
        const out = preserveLineIndent('普通\n\t一级\n\t\t二级');
        expect(out).toContain('data-level="1" style="--fakecard-level:1">一级');
        expect(out).toContain('data-level="2" style="--fakecard-level:2">二级');
    });

    it('ends plain indentation blocks after an unindented line following a list', () => {
        const out = preserveLineIndent([
            '- 列表项',
            '    列表续行',
            '普通段落',
            '    独立缩进',
        ].join('\n'));
        expect(out).toContain('    列表续行');
        expect(out).toContain('普通段落');
        expect(out).toContain('data-level="1" style="--fakecard-level:1">独立缩进');
        expect(out.match(/fakecard-indent-block/g)).toHaveLength(1);
    });
});
