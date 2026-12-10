import MagicString from 'magic-string';
import type ts from 'typescript';
import type { TsFacade } from '../../facade';
import { nextLineOrNonWhitespace } from '../utils/tsAst';
import { SpanMapGenerator } from '../../utils/spanMap';

export function moveAllInstanceImports(
    ts: TsFacade,
    tsAst: ts.SourceFile,
    astOffset: number,
    hasModuleScript: boolean,
    scriptStart: number,
    str: MagicString,
    spanMapGenerator: SpanMapGenerator | undefined
) {
    let prepend = hasModuleScript ? '\n\n' : '\n';
    const pending: ts.ImportDeclaration[] = [];
    let lastMovedEnd: number | undefined;
    const moveContext: MoveContext = { ts, str, astOffset, scriptStart, spanMapGenerator };
    for (const statement of tsAst.statements) {
        if (ts.isImportDeclaration(statement)) {
            pending.push(statement);
            continue;
        }
        if (pending.length) {
            lastMovedEnd = moveImportGroup(moveContext, pending, prepend);
            pending.length = 0;
            prepend = '\n';
        }
    }
    if (pending.length) {
        lastMovedEnd = moveImportGroup(moveContext, pending, prepend);
        pending.length = 0;
    }

    if (lastMovedEnd != undefined) {
        let adjusted = lastMovedEnd;
        if (str.original.charCodeAt(lastMovedEnd) === 13 /*\r*/) {
            adjusted++;
        }
        if (str.original.charCodeAt(lastMovedEnd) === 10 /*\n*/) {
            adjusted++;
        }
        if (adjusted !== lastMovedEnd) {
            str.move(lastMovedEnd, adjusted, scriptStart + 1);
            lastMovedEnd = adjusted;
        }
        const charBefore = str.original.charCodeAt(lastMovedEnd - 1);
        if (charBefore !== 10 /*\n*/) {
            str.appendLeft(lastMovedEnd, '\n');
        }
    }
}

interface MoveContext {
    ts: TsFacade;
    str: MagicString;
    astOffset: number;
    scriptStart: number;
    spanMapGenerator: SpanMapGenerator | undefined;
}

function moveImportGroup(
    moveContext: MoveContext,
    imports: ts.ImportDeclaration[],
    prependStr: string
) {
    // Starting from the start line of the import or its leading comment
    // Avoid moving the astOffset so that the $store declaration and snippet won't move with it.
    const { ts, str, astOffset, scriptStart, spanMapGenerator } = moveContext;
    const start = nextLineOrNonWhitespace(ts, str.original, imports[0].pos + astOffset);
    if (str.original.charCodeAt(start - 1) === 10 /*\n*/) {
        spanMapGenerator?.ignoreMappingForPosition(start - 1);
    }

    if (prependStr) {
        str.appendRight(start, prependStr);
    }

    // Next auto-import is inserted here. Remove import also ends with here.
    const end = nextLineOrNonWhitespace(
        ts,
        str.original,
        imports[imports.length - 1].end + astOffset
    );
    str.move(start, end, scriptStart + 1);
    return end;
}
