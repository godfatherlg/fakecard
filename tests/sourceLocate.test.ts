import { describe, expect, it } from 'vitest';
import type { CardRecord } from '../src/card';
import {
    findSourceLineMatch,
    findSourceSnapshot,
    normalizeSourceLine,
    normalizeSourceText,
    scoreNormalizedMatch,
    sourceAnchorCandidates,
    sourceBadgeCandidates,
    sourceBadgeContinuationCandidates,
} from '../src/sourceLocate';

function card(partial: Partial<CardRecord> & Pick<CardRecord, 'type'>): CardRecord {
    const now = '2026-01-01T00:00:00.000Z';
    return {
        id: `c_${Math.random().toString(36).slice(2, 8)}`,
        deck: 'default',
        front: '',
        back: '',
        source: { path: 'note.md' },
        tags: [],
        created: now,
        updated: now,
        ...partial,
    };
}

describe('source line normalization', () => {
    it('keeps the visible text and drops block and inline markup', () => {
        expect(normalizeSourceLine('1. 因为==通常==的 {{c1::棘突}} 偏左')).toBe('因为通常的棘突偏左');
        expect(normalizeSourceLine('## 小青龙汤 *')).toBe('小青龙汤');
        expect(normalizeSourceLine('> - [ ] 任务 **重点**')).toBe('任务重点');
        expect(normalizeSourceLine('[[笔记|别名]] 和 [链接](https://example.com)')).toBe('别名和链接');
    });

    it('normalizes rendered DOM text the same way as note lines', () => {
        expect(normalizeSourceText('因为通常的 {{c1::棘突}} 偏左')).toBe('因为通常的棘突偏左');
        expect(normalizeSourceText('因为通常的 棘突 偏左')).toBe(normalizeSourceText('因为通常的棘突偏左'));
    });
});

describe('approximate source line resolution', () => {
    it('finds a marked heading after lines were inserted above it', () => {
        const qa = card({
            type: 'qa',
            front: '小青龙汤',
            back: '小青龙汤 组成：麻黄',
            source: { path: 'note.md', heading: '小青龙汤' },
        });
        const lines = ['新增段落', '', '# 小青龙汤 *', '组成：麻黄、桂枝'];
        expect(findSourceLineMatch(lines, qa)?.index).toBe(2);
    });

    it('finds a manual Q&A card whose question is not in the note', () => {
        const qa = card({
            type: 'qa',
            front: '我自己整理的问题',
            back: '选中的原文内容',
            source: { path: 'note.md' },
        });
        const lines = ['开头', '选中的原文内容', '结尾'];
        expect(findSourceLineMatch(lines, qa)?.index).toBe(1);
    });

    it('finds a cloze line moved elsewhere with highlight and cloze syntax intact', () => {
        const cloze = card({
            type: 'cloze',
            front: '因为[___]的棘突偏左',
            back: '因为通常的棘突偏左',
            clozeText: '因为{{c1::通常}}的棘突偏左',
            clozeGroup: 1,
            source: { path: 'note.md', snapshot: '3. 因为==通常==的棘突偏左' },
        });
        const lines = ['别的内容', '- 因为==通常==的棘突偏左', '另一条'];
        expect(findSourceLineMatch(lines, cloze)?.index).toBe(1);
    });

    it('still finds a slightly edited line by similarity', () => {
        const cloze = card({
            type: 'cloze',
            front: '因为[___]的棘突偏左',
            back: '因为通常的棘突偏左',
            clozeText: '因为{{c1::通常}}的棘突偏左',
            clozeGroup: 1,
            source: {
                path: 'note.md',
                snapshot: '1. 因为一般人的竖脊肌是左侧强壮对于右侧，棘突一边略左偏',
            },
        });
        const lines = [
            '前言',
            '1. 因为一般人的竖脊肌是左侧强壮对于右侧，棘突一边略偏左',
            '后记',
        ];
        expect(findSourceLineMatch(lines, cloze)?.index).toBe(1);
    });

    it('does not jump to an unrelated line after the block is deleted', () => {
        const cloze = card({
            type: 'cloze',
            front: '因为[___]的棘突偏左',
            back: '因为通常的棘突偏左',
            clozeText: '因为{{c1::通常}}的棘突偏左',
            clozeGroup: 1,
            source: { path: 'note.md', snapshot: '1. 因为通常的棘突偏左' },
        });
        const lines = ['完全无关的内容', '另一个主题的笔记'];
        expect(findSourceLineMatch(lines, cloze)).toBeNull();
    });

    it('does not jump to a similar sibling line when the block was deleted', () => {
        const cloze = card({
            type: 'cloze',
            front: 'item one with [___]',
            back: 'item one with highlight one',
            clozeText: 'item one with {{c1::highlight one}}',
            clozeGroup: 1,
            source: { path: 'note.md', snapshot: '- item one with ==highlight one==' },
        });
        const lines = ['- item two with ==highlight two=='];
        expect(findSourceLineMatch(lines, cloze)).toBeNull();
    });

    it('finds an image embed after it moved', () => {
        const image = card({
            type: 'image',
            image: { path: 'fakecard/images/photo.png', groups: [] },
            source: { path: 'note.md', snapshot: 'fakecard/images/photo.png' },
        });
        const lines = ['# 图片', '', '![[photo.png|300]]'];
        expect(findSourceLineMatch(lines, image)?.index).toBe(2);
    });

    it('finds a map card line from its outline text', () => {
        const map = card({
            type: 'map',
            front: '根节点\n分支 A',
            back: '根节点\n分支 A',
            mapText: '根节点\n- 分支 A with {{c1::hole}}',
            mapGroup: 1,
            source: { path: 'note.md', snapshot: '- 分支 A with ==hole==' },
        });
        const lines = ['## 其他', '- 分支 A with hole'];
        expect(findSourceLineMatch(lines, map)?.index).toBe(1);
    });

    it('exposes anchors for all fields that can hold source text', () => {
        const qa = card({
            type: 'qa',
            front: '问题',
            back: '答案',
            source: { path: 'note.md', heading: '标题', snapshot: '问题' },
        });
        expect(sourceAnchorCandidates(qa)).toEqual(expect.arrayContaining(['标题', '问题', '答案']));
    });

    it('uses only the map root line for the reading-view badge', () => {
        const map = card({
            type: 'map',
            front: '根节点\n- 子节点 A with {{c1::甲}}\n- 子节点 B with {{c1::乙}}',
            back: '根节点\n- 子节点 A with 甲\n- 子节点 B with 乙',
            mapText: '根节点\n- 子节点 A with {{c1::甲}}\n- 子节点 B with {{c1::乙}}',
            mapGroup: 1,
            mapGroupId: 'g1',
            source: {
                path: 'note.md',
                snapshot: '根节点\n- 子节点 A with {{c1::甲}}\n- 子节点 B with {{c1::乙}}',
            },
        });
        const anchors = sourceBadgeCandidates(map);
        expect(anchors).toContain('根节点');
        expect(anchors).not.toContain('子节点awith甲');
        expect(anchors).not.toContain('子节点bwith乙');
        expect(sourceBadgeContinuationCandidates(map)[0]).toBe('子节点awith甲');
    });

    it('keeps a cloze selection heading and the content right below it as contiguous anchors', () => {
        const cloze = card({
            type: 'cloze',
            front: '### 马工程版学生观\n因为[___]',
            back: '### 马工程版学生观\n因为通常的棘突偏左',
            clozeText: '### 马工程版学生观\n因为{{c1::通常}}的棘突偏左',
            clozeGroup: 1,
            source: {
                path: 'note.md',
                snapshot: '### 马工程版学生观\n因为==通常==的棘突偏左',
            },
        });
        expect(sourceBadgeCandidates(cloze)[0]).toBe('马工程版学生观');
        expect(sourceBadgeContinuationCandidates(cloze)[0]).toBe('因为通常的棘突偏左');
    });

    it('does not create continuation anchors for Q&A or image cards', () => {
        const qa = card({
            type: 'qa',
            front: '问题',
            back: '答案\n第二行',
            source: { path: 'note.md', snapshot: '问题\n第二行' },
        });
        const image = card({
            type: 'image',
            image: { path: 'fakecard/images/photo.png', groups: [] },
            source: { path: 'note.md', snapshot: 'photo.png\n第二行' },
        });
        expect(sourceBadgeContinuationCandidates(qa)).toEqual([]);
        expect(sourceBadgeContinuationCandidates(image)).toEqual([]);
    });

    it('does not treat a short title inside a long paragraph as a close match', () => {
        expect(scoreNormalizedMatch('教育发展过程中的特点', '教育发展')).toBeLessThan(0.7);
        expect(scoreNormalizedMatch('教育发展', '教育发展')).toBe(1);
    });
});

describe('imported source snapshots', () => {
    it('matches a source line when an AI tool changed punctuation and emphasis', () => {
        const qa = card({
            type: 'qa',
            front: 'AI改写的问题',
            back: 'AI写的答案\n关键内容：原始句子的核心要点，保持不变。',
        });
        const content = '# 笔记\n\n关键内容：原始句子的**核心要点**, 保持不变\n';
        expect(findSourceSnapshot(content, qa)).toBe('关键内容：原始句子的核心要点，保持不变。');
    });

    it('checks every answer line instead of only the first one', () => {
        const qa = card({
            type: 'qa',
            front: 'AI改写的问题',
            back: ['一、AI前言', '二、原始材料中的关键句子出现在这里', '三、AI总结'].join('\n'),
        });
        const content = '# 笔记\n\n原始材料中的关键句子出现在这里。\n';
        expect(findSourceSnapshot(content, qa)).toBe('二、原始材料中的关键句子出现在这里');
    });

    it('prefers the distinctive block start over an earlier generic short line', () => {
        const snapshot = [
            '- 111.杨老师经常担心的问题是学生们需要的吗',
            '    答案:==D==',
            '    解析:四字表明尚未达最高阶段',
        ].join('\n');
        const cloze = card({
            type: 'cloze',
            clozeText: snapshot.replace(/==/g, ''),
            source: { path: '题库.md', snapshot },
        });
        const lines = [
            '- 77.黄老师经常带学生到学校的荷花池观察荷叶和荷花',
            '    答案:D',
            '    解析:新课改强调教师是课程的建设者和开发者',
            '- 111.杨老师经常担心的问题是学生们需要的吗',
            '    答案:D',
            '    解析:四字表明尚未达最高阶段',
        ];
        expect(findSourceLineMatch(lines, cloze)).toEqual({ index: 3, score: 1 });
    });

    it('returns nothing when neither the card nor the source excerpt is in the note', () => {
        const qa = card({ type: 'qa', front: '问题', back: '完全无关的答案' });
        expect(findSourceSnapshot('# 其他笔记\n\n另一段内容', qa)).toBeUndefined();
    });
});
