program TramoDeploy;

{ App de deploy do Tramo na VPS (homologacao e producao). Ver ..\README.md.
  Compilar: build.cmd (Win64 Release) ou abrir este .dpr no RAD Studio 12. }

uses
  Vcl.Forms,
  TramoDeployUtilU in 'TramoDeployUtilU.pas',
  TramoDeployConfigU in 'TramoDeployConfigU.pas',
  TramoDeployProcU in 'TramoDeployProcU.pas',
  TramoDeploySshU in 'TramoDeploySshU.pas',
  TramoDeployFluxosU in 'TramoDeployFluxosU.pas',
  TramoDeployBaseU in 'TramoDeployBaseU.pas',
  TramoDeployAssistenteU in 'TramoDeployAssistenteU.pas',
  TramoDeployMainU in 'TramoDeployMainU.pas';

{$R TramoDeploy.res}

begin
  {$IFDEF DEBUG} ReportMemoryLeaksOnShutdown := True; {$ENDIF}
  Application.Initialize;
  Application.MainFormOnTaskbar := True;
  Application.Title := 'Tramo Deploy';
  Application.CreateForm(TFormPrincipal, FormPrincipal);
  Application.Run;
end.
