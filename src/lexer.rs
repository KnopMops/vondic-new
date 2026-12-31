use std::fmt;

#[derive(Debug, Clone, PartialEq)]
pub enum TokenKind {
    // Keywords
    Declare,
    Namespace,
    Enum,
    Readonly,
    Function,
    Class,
    Interface,
    Implements,
    Trait,
    Use,
    Fn,
    Match,
    Public,
    Private,
    Protected,
    New,
    Return,
    If,
    ElseIf,
    Else,
    While,
    For,
    Foreach,
    As,
    Break,
    Continue,
    Echo,
    Const,
    Static,
    Extends,
    Switch,
    Case,
    Default,
    Try,
    Catch,
    Finally,
    Throw,
    True,
    False,
    Null,

    // Types
    TypeInt,
    TypeFloat,
    TypeString,
    TypeBool,
    TypeVoid,
    TypeArray,
    TypeMixed,

    // Literals & Identifiers
    Ident(String),
    Var(String),
    IntLit(i64),
    FloatLit(f64),
    StringLit(String),

    // Operators
    Plus,
    Minus,
    Star,
    Slash,
    Percent,
    Dot,
    Assign,
    PlusAssign,
    MinusAssign,
    StarAssign,
    SlashAssign,
    PercentAssign,
    BitAndAssign,
    BitOrAssign,
    BitXorAssign,
    ShlAssign,
    ShrAssign,
    DotAssign,
    PlusPlus,
    MinusMinus,
    Eq,
    StrictEq,
    Neq,
    StrictNeq,
    Lt,
    Le,
    Gt,
    Ge,
    And,
    Or,
    BitAnd,
    BitOr,
    BitXor,
    BitNot,
    Shl,
    Shr,
    Bang,
    Arrow,        // ->
    NullSafeArrow,// ?->
    FatArrow,     // =>
    DoubleColon,  // ::
    Question,     // ?
    NullCoalesce, // ??
    Backslash,    // \

    // Delimiters
    LParen,
    RParen,
    LBrace,
    RBrace,
    LBracket,
    RBracket,
    Semi,
    Comma,
    Colon,

    Eof,
}

#[derive(Debug, Clone)]
pub struct Token {
    pub kind: TokenKind,
    pub line: usize,
    pub col: usize,
}

#[derive(Debug)]
pub struct LexError {
    pub message: String,
    pub line: usize,
    pub col: usize,
}

impl fmt::Display for LexError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(f, "Lexer error at {}:{}: {}", self.line, self.col, self.message)
    }
}

pub fn tokenize(source: &str) -> Result<Vec<Token>, LexError> {
    let source = source.trim_start_matches('\u{FEFF}');
    let chars: Vec<char> = source.chars().collect();
    let n = chars.len();
    let mut i = 0;
    let mut line = 1usize;
    let mut col = 1usize;
    let mut tokens = Vec::new();

    // Skip leading <?php if present
    if let Some(pos) = source.find("<?php") {
        let prefix = &source[..pos + 5];
        for ch in prefix.chars() {
            if ch == '\n' {
                line += 1;
                col = 1;
            } else {
                col += 1;
            }
        }
        i = prefix.chars().count();
    }

    while i < n {
        let ch = chars[i];

        if ch == ' ' || ch == '\t' || ch == '\r' {
            i += 1;
            col += 1;
            continue;
        }
        if ch == '\n' {
            i += 1;
            line += 1;
            col = 1;
            continue;
        }

        // Closing ?>
        if ch == '?' && i + 1 < n && chars[i + 1] == '>' {
            i += 2;
            col += 2;
            continue;
        }

        // Line comments: // or #
        if (ch == '/' && i + 1 < n && chars[i + 1] == '/') || ch == '#' {
            while i < n && chars[i] != '\n' {
                i += 1;
                col += 1;
            }
            continue;
        }

        // Block comment /* ... */
        if ch == '/' && i + 1 < n && chars[i + 1] == '*' {
            i += 2;
            col += 2;
            while i + 1 < n && !(chars[i] == '*' && chars[i + 1] == '/') {
                if chars[i] == '\n' {
                    line += 1;
                    col = 1;
                } else {
                    col += 1;
                }
                i += 1;
            }
            i += 2;
            col += 2;
            continue;
        }

        let start_line = line;
        let start_col = col;

        // String literal
        if ch == '"' || ch == '\'' {
            let quote = ch;
            i += 1;
            col += 1;
            let mut s = String::new();
            while i < n && chars[i] != quote {
                if chars[i] == '\\' && i + 1 < n {
                    let nxt = chars[i + 1];
                    match nxt {
                        'n' => s.push('\n'),
                        't' => s.push('\t'),
                        'r' => s.push('\r'),
                        '\\' => s.push('\\'),
                        '"' => s.push('"'),
                        '\'' => s.push('\''),
                        other => s.push(other),
                    }
                    i += 2;
                    col += 2;
                } else {
                    if chars[i] == '\n' {
                        line += 1;
                        col = 1;
                    } else {
                        col += 1;
                    }
                    s.push(chars[i]);
                    i += 1;
                }
            }
            if i >= n {
                return Err(LexError {
                    message: "Unterminated string literal".into(),
                    line: start_line,
                    col: start_col,
                });
            }
            i += 1;
            col += 1;
            tokens.push(Token {
                kind: TokenKind::StringLit(s),
                line: start_line,
                col: start_col,
            });
            continue;
        }

        // Variable $name
        if ch == '$' {
            i += 1;
            col += 1;
            let start = i;
            while i < n && (chars[i].is_alphanumeric() || chars[i] == '_') {
                i += 1;
                col += 1;
            }
            if i == start {
                return Err(LexError {
                    message: "Expected variable name after '$'".into(),
                    line: start_line,
                    col: start_col,
                });
            }
            let name: String = chars[start..i].iter().collect();
            tokens.push(Token {
                kind: TokenKind::Var(name),
                line: start_line,
                col: start_col,
            });
            continue;
        }

        // Number (supports decimal, float, 0xHEX, and 0bBINARY)
        if ch.is_ascii_digit() {
            let start = i;
            if ch == '0' && i + 1 < n && (chars[i + 1] == 'x' || chars[i + 1] == 'X') {
                i += 2;
                col += 2;
                let hex_start = i;
                while i < n && chars[i].is_ascii_hexdigit() {
                    i += 1;
                    col += 1;
                }
                let hex_str: String = chars[hex_start..i].iter().collect();
                let val = i64::from_str_radix(&hex_str, 16).unwrap_or(0);
                tokens.push(Token { kind: TokenKind::IntLit(val), line: start_line, col: start_col });
                continue;
            }
            if ch == '0' && i + 1 < n && (chars[i + 1] == 'b' || chars[i + 1] == 'B') {
                i += 2;
                col += 2;
                let bin_start = i;
                while i < n && (chars[i] == '0' || chars[i] == '1') {
                    i += 1;
                    col += 1;
                }
                let bin_str: String = chars[bin_start..i].iter().collect();
                let val = i64::from_str_radix(&bin_str, 2).unwrap_or(0);
                tokens.push(Token { kind: TokenKind::IntLit(val), line: start_line, col: start_col });
                continue;
            }
            let mut is_float = false;
            while i < n && chars[i].is_ascii_digit() {
                i += 1;
                col += 1;
            }
            if i + 1 < n && chars[i] == '.' && chars[i + 1].is_ascii_digit() {
                is_float = true;
                i += 1;
                col += 1;
                while i < n && chars[i].is_ascii_digit() {
                    i += 1;
                    col += 1;
                }
            }
            let num_str: String = chars[start..i].iter().collect();
            let kind = if is_float {
                TokenKind::FloatLit(num_str.parse().unwrap())
            } else {
                TokenKind::IntLit(num_str.parse().unwrap())
            };
            tokens.push(Token { kind, line: start_line, col: start_col });
            continue;
        }

        // Identifier / Keyword
        if ch.is_alphabetic() || ch == '_' {
            let start = i;
            while i < n && (chars[i].is_alphanumeric() || chars[i] == '_') {
                i += 1;
                col += 1;
            }
            let word: String = chars[start..i].iter().collect();
            let kind = match word.as_str() {
                "function" => TokenKind::Function,
                "class" => TokenKind::Class,
                "interface" => TokenKind::Interface,
                "implements" => TokenKind::Implements,
                "trait" => TokenKind::Trait,
                "declare" => TokenKind::Declare,
                "namespace" => TokenKind::Namespace,
                "enum" => TokenKind::Enum,
                "readonly" => TokenKind::Readonly,
                "use" => TokenKind::Use,
                "fn" => TokenKind::Fn,
                "match" => TokenKind::Match,
                "public" => TokenKind::Public,
                "private" => TokenKind::Private,
                "protected" => TokenKind::Protected,
                "new" => TokenKind::New,
                "return" => TokenKind::Return,
                "if" => TokenKind::If,
                "elseif" => TokenKind::ElseIf,
                "else" => TokenKind::Else,
                "while" => TokenKind::While,
                "for" => TokenKind::For,
                "foreach" => TokenKind::Foreach,
                "as" => TokenKind::As,
                "break" => TokenKind::Break,
                "continue" => TokenKind::Continue,
                "echo" => TokenKind::Echo,
                "const" => TokenKind::Const,
                "static" => TokenKind::Static,
                "extends" => TokenKind::Extends,
                "switch" => TokenKind::Switch,
                "case" => TokenKind::Case,
                "default" => TokenKind::Default,
                "try" => TokenKind::Try,
                "catch" => TokenKind::Catch,
                "finally" => TokenKind::Finally,
                "throw" => TokenKind::Throw,
                "true" => TokenKind::True,
                "false" => TokenKind::False,
                "null" => TokenKind::Null,
                "int" => TokenKind::TypeInt,
                "float" => TokenKind::TypeFloat,
                "string" => TokenKind::TypeString,
                "bool" => TokenKind::TypeBool,
                "void" => TokenKind::TypeVoid,
                "array" => TokenKind::TypeArray,
                "mixed" => TokenKind::TypeMixed,
                _ => TokenKind::Ident(word),
            };
            tokens.push(Token { kind, line: start_line, col: start_col });
            continue;
        }

        // 3-char operators
        if i + 2 < n {
            let s3: String = chars[i..i + 3].iter().collect();
            let k3 = match s3.as_str() {
                "===" => Some(TokenKind::StrictEq),
                "!==" => Some(TokenKind::StrictNeq),
                "<<=" => Some(TokenKind::ShlAssign),
                ">>=" => Some(TokenKind::ShrAssign),
                "?->" => Some(TokenKind::NullSafeArrow),
                _ => None,
            };
            if let Some(kind) = k3 {
                tokens.push(Token { kind, line: start_line, col: start_col });
                i += 3;
                col += 3;
                continue;
            }
        }

        // 2-char operators
        if i + 1 < n {
            let s2: String = chars[i..i + 2].iter().collect();
            let k2 = match s2.as_str() {
                "==" => Some(TokenKind::Eq),
                "!=" => Some(TokenKind::Neq),
                "<=" => Some(TokenKind::Le),
                ">=" => Some(TokenKind::Ge),
                "&&" => Some(TokenKind::And),
                "||" => Some(TokenKind::Or),
                "++" => Some(TokenKind::PlusPlus),
                "--" => Some(TokenKind::MinusMinus),
                "+=" => Some(TokenKind::PlusAssign),
                "-=" => Some(TokenKind::MinusAssign),
                "*=" => Some(TokenKind::StarAssign),
                "/=" => Some(TokenKind::SlashAssign),
                "%=" => Some(TokenKind::PercentAssign),
                "&=" => Some(TokenKind::BitAndAssign),
                "|=" => Some(TokenKind::BitOrAssign),
                "^=" => Some(TokenKind::BitXorAssign),
                ".=" => Some(TokenKind::DotAssign),
                "<<" => Some(TokenKind::Shl),
                ">>" => Some(TokenKind::Shr),
                "->" => Some(TokenKind::Arrow),
                "=>" => Some(TokenKind::FatArrow),
                "::" => Some(TokenKind::DoubleColon),
                "??" => Some(TokenKind::NullCoalesce),
                _ => None,
            };
            if let Some(kind) = k2 {
                tokens.push(Token { kind, line: start_line, col: start_col });
                i += 2;
                col += 2;
                continue;
            }
        }

        // 1-char tokens
        let k1 = match ch {
            '+' => TokenKind::Plus,
            '-' => TokenKind::Minus,
            '*' => TokenKind::Star,
            '/' => TokenKind::Slash,
            '%' => TokenKind::Percent,
            '.' => TokenKind::Dot,
            '=' => TokenKind::Assign,
            '<' => TokenKind::Lt,
            '>' => TokenKind::Gt,
            '&' => TokenKind::BitAnd,
            '|' => TokenKind::BitOr,
            '^' => TokenKind::BitXor,
            '~' => TokenKind::BitNot,
            '!' => TokenKind::Bang,
            '(' => TokenKind::LParen,
            ')' => TokenKind::RParen,
            '{' => TokenKind::LBrace,
            '}' => TokenKind::RBrace,
            '[' => TokenKind::LBracket,
            ']' => TokenKind::RBracket,
            ';' => TokenKind::Semi,
            ',' => TokenKind::Comma,
            ':' => TokenKind::Colon,
            '?' => TokenKind::Question,
            '\\' => TokenKind::Backslash,
            _ => {
                return Err(LexError {
                    message: format!("Unexpected character '{}'", ch),
                    line: start_line,
                    col: start_col,
                });
            }
        };
        tokens.push(Token { kind: k1, line: start_line, col: start_col });
        i += 1;
        col += 1;
    }

    tokens.push(Token { kind: TokenKind::Eof, line, col });
    Ok(tokens)
}
