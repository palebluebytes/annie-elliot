{
  description = "A Nix-flake-based pnpm typescript development environment";

  # Make sure packages are in the binary cache
  inputs.nixpkgs.url = "github:NixOS/nixpkgs/nixos-unstable";

  outputs = { self, nixpkgs }:
    let
      inherit (builtins) attrValues;

      supportedSystems = [ "x86_64-linux" ];

      forEachSupportedSystem = f:
        nixpkgs.lib.genAttrs supportedSystems (system:
          f {
            pkgs = import nixpkgs { inherit system; };
            inherit system;
          });

    in {
      devShells = forEachSupportedSystem ({ pkgs, system }: {
        default = pkgs.mkShell {
          packages = attrValues {
            # Nix
            inherit (pkgs) nil nixfmt;

            # Language Servers
            inherit (pkgs) yaml-language-server vscode-langservers-extracted;
            inherit (pkgs.nodePackages)
              typescript-language-server bash-language-server;

            # Node
            inherit (pkgs) nodejs_24;
            inherit (pkgs.nodePackages) pnpm;

            # Python (for stylelint)
            inherit (pkgs) python3;

            # Browser for testing
            inherit (pkgs) chromium;

            # CA bundle — see the shellHook
            inherit (pkgs) cacert;
          };

          shellHook = ''
            export PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH="${pkgs.chromium}/bin/chromium"
            export PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1

            # Chromium's process-singleton socket lives in $TMPDIR, and a Unix
            # domain socket path cannot exceed 108 bytes. Chromium appends 45 of
            # them (`/org.chromium.Chromium.XXXXXX/SingletonSocket`), so a
            # $TMPDIR over 62 characters aborts EVERY launch at
            # `FATAL process_singleton_posix.cc Socket path too long`, exit 133,
            # before a single test runs. `nix develop` is what tips it over: it
            # appends its own `nix-shell.XXXXXX` to the TMPDIR it inherited, and
            # a sandboxed or XDG-style TMPDIR is already long before that.
            #
            # This looks exactly like a broken browser, and it is worth knowing
            # that it is not: the symptom is a hard crash with no stack and no
            # test output, which invites bumping or unpinning chromium to chase
            # it. Chromium is pinned HERE rather than by Playwright precisely so
            # the visual baselines survive a Playwright bump -- re-pinning it to
            # fix this would move every baseline for a path-length bug.
            #
            # Only shortened when it would actually overflow, so machines with a
            # short TMPDIR keep the one they chose.
            if [ "''${#TMPDIR}" -gt 62 ]; then
              export TMPDIR="/tmp/annie-elliot-$(id -u)"
              mkdir -p "$TMPDIR"
            fi

            # `wrangler dev` runs the workers in workerd, which uses its own TLS
            # stack and finds no trust store in a bare Nix shell: every outbound
            # fetch dies with "TLS peer's certificate is not trusted". The
            # calendar worker does nothing BUT an outbound fetch, so it cannot be
            # exercised locally without this. Pointed at Nix's own bundle rather
            # than /etc/ssl/certs, which is host-specific and absent on NixOS and
            # macOS.
            export SSL_CERT_FILE="${pkgs.cacert}/etc/ssl/certs/ca-bundle.crt"
            export NODE_EXTRA_CA_CERTS="$SSL_CERT_FILE"
          '';
        };
      });
    };
}
